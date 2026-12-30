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
import { computeOrderState, nextCustomerOrderNo, productionLabel, withFulfilment } from "./customerLink.service.js";
import { toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";
import { applyMovementInSession } from "./movement.service.js";

function cleanUnit(unit) {
  const str = String(unit || "pcs").trim();
  const stripped = str.replace(/^\d+(?:\.\d+)?\s*/, "").trim();
  return stripped || "pcs";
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
  // Orders saved before sources existed have none, and are regular orders.
  if (query.source) filter.source = query.source === "pos" ? "pos" : { $ne: "pos" };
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
  const [items, total] = await Promise.all([
    CustomerOrder.find(filter)
      .sort(sortSpec(query.sort, ["createdAt", "orderNo", "status", "totalAmount"]))
      .skip(paging.skip)
      .limit(paging.limit)
      .populate({ path: "customer", select: "name phone address addresses" })
      .populate({ path: "createdBy", select: "name" })
      .lean(),
    CustomerOrder.countDocuments(filter),
  ]);

  const enriched = await withFulfilment(items.map(shapeCustomerOrder));

  return pageResult(enriched, total, paging);
}

export async function getCustomerOrder(id) {
  const order = await CustomerOrder.findById(id)
    .populate({ path: "customer", select: "name phone email address addresses gstin" })
    .populate({ path: "createdBy", select: "name" })
    .lean();
  if (!order) throw ApiError.notFound("Order not found");
  const [enriched] = await withFulfilment([shapeCustomerOrder(order)]);
  return enriched;
}

async function resolveLineCatalog(itemInput, session) {
  const itemType = itemInput.itemType || (itemInput.yantra ? "Yantra" : "Material");
  const targetId = itemInput.material || itemInput.yantra || itemInput.itemId;
  if (itemType === "Yantra") {
    const yantra = await Yantra.findOne({ _id: targetId, archivedAt: null }, { name: 1, sellingPrice: 1 })
      .session(session)
      .lean();
    if (!yantra) throw ApiError.badRequest("Selected product no longer exists");
    return {
      itemType: "Yantra",
      yantra: yantra._id,
      material: null,
      name: yantra.name,
      unit: "pcs",
      rate: yantra.sellingPrice ?? 0,
    };
  }
  const material = await Material.findOne({ _id: targetId, archivedAt: null }, { name: 1, unit: 1, sellingPrice: 1 })
    .session(session)
    .lean();
  if (!material) throw ApiError.badRequest("Selected material no longer exists or is archived");
  return {
    itemType: "Material",
    material: material._id,
    yantra: null,
    name: material.name,
    unit: cleanUnit(material.unit),
    rate: material.sellingPrice ?? 0,
  };
}

export async function createCustomerOrder(data, ctx) {
  const customer = await Customer.findOne({ _id: data.customer, archivedAt: null }, { name: 1 }).lean();
  if (!customer) throw ApiError.badRequest("Selected customer not found or archived");

  const createdId = await withTransaction(async (session) => {
    const orderNo = await nextCustomerOrderNo(session);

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

      // Rates are never typed in: they come from the product, and stay fixed once a line is part delivered.
      const [priced] = await withFulfilment([shapeCustomerOrder(order.toObject())], session);
      const currentRates = new Map(priced.items.map((it) => [it.id, it.currentRate]));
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
          existing.rate = currentRates.get(String(existing._id)) ?? existing.rate;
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

export async function sendCustomerOrderToProduction(id, { items: requested }, ctx) {
  const result = await withTransaction(async (session) => {
    const order = await CustomerOrder.findById(id).populate({ path: "customer", select: "name phone" }).session(session);
    if (!order) throw ApiError.notFound("Order not found");
    if (order.status === "cancelled" || order.status === "delivered") {
      throw ApiError.conflict(`Cannot produce a ${order.status} order`);
    }
    const [fulfilment] = await withFulfilment([shapeCustomerOrder(order.toObject())], session);
    let toProduce;
    if (requested) {
      toProduce = requested.map(({ itemId, qty }) => {
        const item = fulfilment.items.find((it) => it.id === itemId);
        if (!item?.yantra) throw ApiError.badRequest("Order item not found");
        const max = Math.ceil(Math.max(0, item.pendingQty - item.inProductionQty));
        if (qty > max) throw ApiError.badRequest(`${item.name}: at most ${max} more can be sent to production.`);
        return { yantra: item.yantra, qty };
      });
    } else {
      toProduce = fulfilment.items
        .filter((it) => it.shortageQty > 0)
        .map((it) => ({ yantra: it.yantra, qty: Math.ceil(it.shortageQty) }));
    }
    if (toProduce.length === 0) {
      throw ApiError.conflict(`Nothing to produce for ${order.orderNo}: stock and running production already cover it.`);
    }

    const createdNumbers = [];
    const custLabel = order.customer ? productionLabel(order.customer, order.orderNo) : order.orderNo;

    for (const it of toProduce) {
      const orderNumber = await nextCode("ORD", session);
      await Order.create(
        [
          {
            orderNumber,
            barcode: orderNumber,
            yantraId: it.yantra,
            quantity: it.qty,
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
    order.productionOrderNos.push(...createdNumbers);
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
