import mongoose from "mongoose";
import { Customer } from "../models/Customer.js";
import { CustomerOrder } from "../models/CustomerOrder.js";
import { Material } from "../models/Material.js";
import { Order } from "../models/Order.js";
import { Yantra } from "../models/Yantra.js";
import { StockMovement } from "../models/StockMovement.js";
import { nextCode } from "../models/Counter.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult, sortSpec } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";
import { applyMovementInSession } from "./movement.service.js";

function cleanUnit(unit) {
  const str = String(unit || "pcs").trim();
  const stripped = str.replace(/^\d+(?:\.\d+)?\s*/, "").trim();
  return stripped || "pcs";
}

function computeOrderState(items, currentStatus) {
  if (currentStatus === "cancelled") {
    let totalAmount = 0;
    let deliveredAmount = 0;
    for (const it of items) {
      totalAmount += (it.orderedQty || 0) * (it.rate || 0);
      deliveredAmount += (it.deliveredQty || 0) * (it.rate || 0);
    }
    return { status: "cancelled", totalAmount, deliveredAmount };
  }

  let totalAmount = 0;
  let deliveredAmount = 0;
  let anyDelivered = false;
  let allDelivered = true;

  for (const it of items) {
    const ordered = it.orderedQty || 0;
    const delivered = it.deliveredQty || 0;
    const rate = it.rate || 0;
    totalAmount += ordered * rate;
    deliveredAmount += delivered * rate;
    if (delivered > 0) anyDelivered = true;
    if (delivered < ordered) allDelivered = false;
  }

  const status = items.length > 0 && allDelivered ? "delivered" : anyDelivered ? "partial" : "pending";
  return { status, totalAmount, deliveredAmount };
}

function shapeCustomerOrder(order) {
  const { customer, createdBy, ...rest } = toId(order);
  const cust = customer && typeof customer === "object" && customer.name ? customer : null;
  return {
    ...rest,
    customerId: String(cust?._id ?? customer),
    customer: cust
      ? { id: String(cust._id), name: cust.name, phone: cust.phone || "", address: cust.address || "", addresses: cust.addresses || [] }
      : null,
    createdBy:
      createdBy && typeof createdBy === "object" && createdBy.name
        ? { id: String(createdBy._id), name: createdBy.name }
        : createdBy
          ? String(createdBy)
          : null,
    items: (rest.items || []).map((it) => ({
      ...toId(it),
      material: it.material ? String(it.material) : null,
      yantra: it.yantra ? String(it.yantra) : null,
      pendingQty: Math.max(0, (it.orderedQty || 0) - (it.deliveredQty || 0)),
      amount: (it.orderedQty || 0) * (it.rate || 0),
      deliveries: (it.deliveries || []).map(toId),
    })),
  };
}

export async function listCustomerOrders(query) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.customer) filter.customer = new mongoose.Types.ObjectId(query.customer);
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) {
      const end = new Date(query.to);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    const matchingCustomers = await Customer.find({ name: pattern }, { _id: 1 }).lean();
    const custIds = matchingCustomers.map((c) => c._id);
    filter.$or = [{ orderNo: pattern }, ...(custIds.length ? [{ customer: { $in: custIds } }] : [])];
  }

  const paging = pageParams(query);
  const [items, total, allProdOrders] = await Promise.all([
    CustomerOrder.find(filter)
      .sort(sortSpec(query.sort, ["createdAt", "orderNo", "status", "totalAmount"]))
      .skip(paging.skip)
      .limit(paging.limit)
      .populate({ path: "customer", select: "name phone address addresses" })
      .populate({ path: "createdBy", select: "name" })
      .lean(),
    CustomerOrder.countDocuments(filter),
    Order.find({}, { orderNumber: 1, yantraId: 1, status: 1, customer: 1, dispatchedAt: 1 }).lean(),
  ]);

  const prodByNumber = new Map(allProdOrders.map((o) => [o.orderNumber, o]));
  const prodByCustOrderNo = new Map();
  for (const po of allProdOrders) {
    const m = po.customer?.match(/\b(ORD-\d{6})\b/);
    if (m) {
      if (!prodByCustOrderNo.has(m[1])) prodByCustOrderNo.set(m[1], []);
      prodByCustOrderNo.get(m[1]).push(po);
    }
  }

  const enriched = items.map((co) => {
    const shaped = shapeCustomerOrder(co);
    const linked = [
      ...(shaped.productionOrderNos || []).map((n) => prodByNumber.get(n)).filter(Boolean),
      ...(prodByCustOrderNo.get(shaped.orderNo) || []),
    ];

    const dispatchedYantras = new Set();
    const activeProdYantras = new Set();
    let latestDispatchedAt = shaped.productionDispatchedAt || null;

    for (const po of linked) {
      const yid = String(po.yantraId);
      if (po.status === "Dispatched") {
        dispatchedYantras.add(yid);
        if (!latestDispatchedAt) latestDispatchedAt = po.dispatchedAt || new Date();
      } else if (po.status !== "Cancelled") {
        activeProdYantras.add(yid);
      }
    }

    if (latestDispatchedAt && !shaped.productionDispatchedAt) {
      shaped.productionDispatchedAt = latestDispatchedAt;
    }

    shaped.items = shaped.items.map((it) => {
      const yid = it.yantra ? String(it.yantra) : null;
      let prodStatus = null;
      let readyToDeliver = true;
      if (yid && dispatchedYantras.has(yid)) {
        prodStatus = "Dispatched";
        readyToDeliver = true;
      } else if (yid && (activeProdYantras.has(yid) || (shaped.productionSentAt && !shaped.productionDispatchedAt))) {
        prodStatus = "In Production";
        readyToDeliver = false;
      }
      return { ...it, prodStatus, readyToDeliver };
    });

    return shaped;
  });

  return pageResult(enriched, total, paging);
}

export async function getCustomerOrder(id) {
  const order = await CustomerOrder.findById(id)
    .populate({ path: "customer", select: "name phone email address addresses gstin" })
    .populate({ path: "createdBy", select: "name" })
    .lean();
  if (!order) throw ApiError.notFound("Order not found");
  return shapeCustomerOrder(order);
}

async function resolveLineCatalog(itemInput, session) {
  const itemType = itemInput.itemType || (itemInput.yantra ? "Yantra" : "Material");
  const targetId = itemInput.material || itemInput.yantra || itemInput.itemId;
  if (itemType === "Yantra") {
    const yantra = await Yantra.findOne({ _id: targetId, archivedAt: null }, { name: 1, sellingPrice: 1, costPrice: 1 })
      .session(session)
      .lean();
    if (!yantra) throw ApiError.badRequest("Selected product no longer exists");
    return {
      itemType: "Yantra",
      yantra: yantra._id,
      material: null,
      name: yantra.name,
      unit: "pcs",
      rate: itemInput.rate ?? yantra.sellingPrice ?? yantra.costPrice ?? 0,
    };
  }
  const material = await Material.findOne({ _id: targetId, archivedAt: null }, { name: 1, unit: 1, sellingPrice: 1, costPrice: 1 })
    .session(session)
    .lean();
  if (!material) throw ApiError.badRequest("Selected material no longer exists or is archived");
  return {
    itemType: "Material",
    material: material._id,
    yantra: null,
    name: material.name,
    unit: cleanUnit(material.unit),
    rate: itemInput.rate ?? material.sellingPrice ?? material.costPrice ?? 0,
  };
}

export async function createCustomerOrder(data, ctx) {
  const customer = await Customer.findOne({ _id: data.customer, archivedAt: null }, { name: 1 }).lean();
  if (!customer) throw ApiError.badRequest("Selected customer not found or archived");

  const createdId = await withTransaction(async (session) => {
    const seqStr = await nextCode("CUST_ORD", session);
    const seq = Number(seqStr.split("-").pop());
    const orderNo = `ORD-${String(seq).padStart(6, "0")}`;

    const items = [];
    for (const rawItem of data.items) {
      const resolved = await resolveLineCatalog(rawItem, session);
      items.push({
        ...resolved,
        orderedQty: rawItem.orderedQty,
        deliveredQty: 0,
        deliveries: [],
      });
    }

    const { status, totalAmount, deliveredAmount } = computeOrderState(items, "pending");
    const [created] = await CustomerOrder.create(
      [
        {
          orderNo,
          customer: customer._id,
          items,
          status,
          totalAmount,
          deliveredAmount,
          notes: data.notes || "",
          createdBy: ctx.user.id,
          createdByName: ctx.user.name,
        },
      ],
      { session },
    );

    await audit(ctx, "customer_order.create", "CustomerOrder", created._id, { orderNo, customer: customer.name, totalAmount }, session);
    return String(created._id);
  });

  invalidateDashboard();
  return getCustomerOrder(createdId);
}

export async function updateCustomerOrder(id, data, ctx) {
  await withTransaction(async (session) => {
    const order = await CustomerOrder.findById(id).session(session);
    if (!order) throw ApiError.notFound("Order not found");
    if (order.status === "cancelled" || order.status === "delivered") {
      throw ApiError.conflict(`Cannot edit a ${order.status} order`);
    }

    if (data.status === "cancelled") {
      order.status = "cancelled";
      await order.save({ session });
      await audit(ctx, "customer_order.cancel", "CustomerOrder", order._id, { orderNo: order.orderNo }, session);
      return;
    }

    if (data.notes !== undefined) order.notes = data.notes;

    if (data.items) {
      const existingById = new Map(order.items.map((it) => [String(it._id), it]));
      const incomingIds = new Set(data.items.filter((i) => i._id).map((i) => String(i._id)));

      for (const oldItem of order.items) {
        if (!incomingIds.has(String(oldItem._id)) && (oldItem.deliveredQty > 0 || oldItem.deliveries.length > 0)) {
          throw ApiError.conflict(`Cannot remove "${oldItem.name}" because deliveries have already been recorded.`);
        }
      }

      const nextItems = [];
      for (const itemInput of data.items) {
        if (itemInput._id && existingById.has(String(itemInput._id))) {
          const existing = existingById.get(String(itemInput._id));
          if (itemInput.orderedQty < existing.deliveredQty) {
            throw ApiError.badRequest(
              `Ordered quantity for "${existing.name}" cannot be less than already delivered quantity (${existing.deliveredQty}).`,
            );
          }
          existing.orderedQty = itemInput.orderedQty;
          existing.rate = itemInput.rate;
          nextItems.push(existing);
        } else {
          const resolved = await resolveLineCatalog(itemInput, session);
          nextItems.push({
            ...resolved,
            orderedQty: itemInput.orderedQty,
            deliveredQty: 0,
            deliveries: [],
          });
        }
      }
      order.items = nextItems;
    }

    const { status, totalAmount, deliveredAmount } = computeOrderState(order.items, order.status);
    order.status = status;
    order.totalAmount = totalAmount;
    order.deliveredAmount = deliveredAmount;
    await order.save({ session });
    await audit(ctx, "customer_order.update", "CustomerOrder", order._id, { orderNo: order.orderNo }, session);
  });

  invalidateDashboard();
  return getCustomerOrder(id);
}

async function deductYantraStockInSession(session, { yantraId, quantity, note, idempotencyKey }, ctx) {
  if (idempotencyKey) {
    const existing = await StockMovement.findOne({ idempotencyKey }).session(session).lean();
    if (existing) return existing;
  }
  const updated = await Yantra.findOneAndUpdate(
    { _id: yantraId, archivedAt: null, stock: { $gte: quantity } },
    { $inc: { stock: -quantity } },
    { new: true, session },
  );
  if (!updated) {
    const current = await Yantra.findById(yantraId, { name: 1, stock: 1 }).session(session).lean();
    if (!current) throw ApiError.notFound("Product not found");
    throw ApiError.conflict(`Insufficient stock for ${current.name}. Available: ${current.stock} pcs, needed: ${quantity} pcs.`, {
      code: "INSUFFICIENT_STOCK",
    });
  }
  const [movement] = await StockMovement.create(
    [
      {
        itemType: "Yantra",
        yantraId,
        type: "OUTBOUND",
        quantity: -quantity,
        balanceAfter: updated.stock,
        note,
        performedBy: ctx.user.id,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      },
    ],
    { session },
  );
  return movement;
}

export async function deliverCustomerOrder(id, { deliveries, idempotencyKey }, ctx) {
  await withTransaction(async (session) => {
    const order = await CustomerOrder.findById(id).session(session);
    if (!order) throw ApiError.notFound("Order not found");
    if (order.status === "cancelled" || order.status === "delivered") {
      throw ApiError.conflict(`Order ${order.orderNo} is already ${order.status}`);
    }

    for (const d of deliveries) {
      const line = order.items.id(d.itemId);
      if (!line) throw ApiError.badRequest("Order item not found");
      const pending = Math.max(0, line.orderedQty - line.deliveredQty);
      if (d.qty > pending) {
        throw ApiError.badRequest(`Delivery quantity (${d.qty}) exceeds pending quantity (${pending}) for ${line.name}.`);
      }

      const key = idempotencyKey ? `${idempotencyKey}:${line._id}` : undefined;
      const noteText = d.note ? `${order.orderNo} · ${d.note}` : `Order ${order.orderNo} delivery`;

      if (line.itemType === "Yantra" && line.yantra) {
        await deductYantraStockInSession(session, { yantraId: line.yantra, quantity: d.qty, note: noteText, idempotencyKey: key }, ctx);
      } else {
        await applyMovementInSession(
          session,
          {
            materialId: line.material,
            type: "OUTBOUND",
            quantity: d.qty,
            note: noteText,
            idempotencyKey: key,
          },
          ctx,
        );
      }

      line.deliveredQty += d.qty;
      line.deliveries.push({
        qty: d.qty,
        note: d.note || "",
        date: new Date(),
        deliveredBy: ctx.user.id,
        deliveredByName: ctx.user.name,
      });
    }

    const { status, totalAmount, deliveredAmount } = computeOrderState(order.items, order.status);
    order.status = status;
    order.totalAmount = totalAmount;
    order.deliveredAmount = deliveredAmount;
    await order.save({ session });

    await audit(ctx, "customer_order.deliver", "CustomerOrder", order._id, { orderNo: order.orderNo, status }, session);
  });

  invalidateDashboard();
  return getCustomerOrder(id);
}

export async function deleteOrCancelCustomerOrder(id, ctx) {
  const order = await CustomerOrder.findById(id).lean();
  if (!order) throw ApiError.notFound("Order not found");

  const hasDelivered = order.items.some((it) => (it.deliveredQty || 0) > 0);
  if (hasDelivered) {
    const updated = await CustomerOrder.findByIdAndUpdate(id, { $set: { status: "cancelled" } }, { new: true })
      .populate({ path: "customer", select: "name phone address addresses" })
      .lean();
    await audit(ctx, "customer_order.cancel", "CustomerOrder", id, { orderNo: order.orderNo });
    invalidateDashboard();
    return {
      action: "cancelled",
      order: shapeCustomerOrder(updated),
      message: "Order has deliveries, so it was marked cancelled and history was kept.",
    };
  }

  await CustomerOrder.deleteOne({ _id: id });
  await audit(ctx, "customer_order.delete", "CustomerOrder", id, { orderNo: order.orderNo });
  invalidateDashboard();
  return { action: "deleted", message: "Order deleted permanently." };
}

export async function sendCustomerOrderToProduction(id, ctx) {
  const result = await withTransaction(async (session) => {
    const order = await CustomerOrder.findById(id).populate({ path: "customer", select: "name phone" }).session(session);
    if (!order) throw ApiError.notFound("Order not found");
    if (order.status === "cancelled" || order.status === "delivered") {
      throw ApiError.conflict(`Cannot produce a ${order.status} order`);
    }
    if (order.productionSentAt) {
      throw ApiError.conflict(`Order ${order.orderNo} was already sent to production (${order.productionOrderNos.join(", ")})`);
    }

    const pendingItems = order.items.filter((it) => Math.max(0, (it.orderedQty || 0) - (it.deliveredQty || 0)) > 0 && it.yantra);
    if (pendingItems.length === 0) {
      throw ApiError.badRequest("No pending product items to produce.");
    }

    const createdNumbers = [];
    const custLabel = order.customer
      ? `${order.customer.name}${order.customer.phone ? ` (${order.customer.phone})` : ""} · ${order.orderNo}`
      : order.orderNo;

    for (const it of pendingItems) {
      const pendingQty = Math.ceil(Math.max(1, it.orderedQty - it.deliveredQty));
      const orderNumber = await nextCode("ORD", session);
      await Order.create(
        [
          {
            orderNumber,
            barcode: orderNumber,
            yantraId: it.yantra,
            quantity: pendingQty,
            customer: custLabel,
            status: "Open",
            createdBy: ctx.user.id,
          },
        ],
        { session },
      );
      createdNumbers.push(orderNumber);
    }

    order.productionSentAt = new Date();
    order.productionOrderNos = createdNumbers;
    await order.save({ session });
    await audit(ctx, "customer_order.produce", "CustomerOrder", order._id, {
      orderNo: order.orderNo,
      productionOrderNos: createdNumbers,
    }, session);

    return { orderNumberList: createdNumbers };
  });

  invalidateDashboard();
  return { order: await getCustomerOrder(id), productionOrderNos: result.orderNumberList };
}
