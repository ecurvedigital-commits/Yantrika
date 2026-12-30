import mongoose from "mongoose";
import { CustomerOrder } from "../models/CustomerOrder.js";
import { HISTORY_STATUSES, Order, ORDER_TRANSITIONS } from "../models/Order.js";
import { Yantra } from "../models/Yantra.js";
import { nextCode } from "../models/Counter.js";
import { StockMovement } from "../models/StockMovement.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult, sortSpec } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { linkedOrderFilter, nextCustomerOrderNo, productionByOrderNo, productionLabel, resolveCustomerInSession } from "./customerLink.service.js";
import { toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";
import { applyMovementInSession, recentMovements } from "./movement.service.js";
import { getOrderRequirements } from "./planning.service.js";

const FIELDS = { orderNumber: 1, barcode: 1, yantraId: 1, quantity: 1, customer: 1, status: 1, createdBy: 1, materialsIssuedAt: 1, completedAt: 1, cancelledAt: 1, createdAt: 1, updatedAt: 1 };

function shapeOrder(order) {
  const { yantraId, createdBy, ...rest } = toId(order);
  const yantra = yantraId && typeof yantraId === "object" && yantraId.name ? yantraId : null;
  return {
    ...rest,
    yantraId: String(yantra?._id ?? yantraId),
    yantra: yantra ? { id: String(yantra._id), name: yantra.name, code: yantra.code, image: yantra.image ?? null } : null,
    createdBy: createdBy && typeof createdBy === "object" && createdBy.name ? { id: String(createdBy._id), name: createdBy.name } : createdBy ? String(createdBy) : null,
  };
}

/** Attaches the customer order each production order was made for, with its delivery progress. */
async function withCustomerOrders(shapedOrders) {
  if (shapedOrders.length === 0) return shapedOrders;
  const linked = await CustomerOrder.find(
    { $or: shapedOrders.flatMap((o) => linkedOrderFilter(o).$or) },
    { orderNo: 1, status: 1, customer: 1, productionOrderNos: 1, "items.yantra": 1, "items.orderedQty": 1, "items.deliveredQty": 1 },
  )
    .populate({ path: "customer", select: "name phone" })
    .lean();
  const byKey = new Map();
  const production = await productionByOrderNo(linked);
  for (const co of linked) for (const key of [co.orderNo, ...(co.productionOrderNos || [])]) byKey.set(key, co);

  return shapedOrders.map((order) => {
    const labelNo = order.customer?.match(/\b(ORD-\d{6})\b/)?.[1];
    const co = byKey.get(order.orderNumber) ?? byKey.get(labelNo);
    if (!co) return { ...order, customerOrder: null };
    // Batches are delivered oldest first, so what is still pending belongs to the newest ones.
    let outstanding = co.items
      .filter((it) => String(it.yantra) === order.yantraId)
      .reduce((sum, it) => sum + Math.max(0, it.orderedQty - it.deliveredQty), 0);
    const newerFirst = (po) => (po.status === "Dispatched" ? new Date(po.dispatchedAt ?? 0).getTime() : Infinity);
    const batches = production
      .get(co.orderNo)
      .filter((po) => String(po.yantraId) === order.yantraId && po.status !== "Cancelled")
      .sort((a, b) => (newerFirst(a) === newerFirst(b) ? 0 : newerFirst(b) - newerFirst(a)));
    let pendingQty = 0;
    for (const batch of batches) {
      const qty = Math.min(outstanding, batch.quantity);
      if (batch.orderNumber === order.orderNumber) pendingQty = qty;
      outstanding -= qty;
    }
    return {
      ...order,
      customerOrder: {
        id: String(co._id),
        orderNo: co.orderNo,
        status: co.status,
        pendingQty,
        customer: co.customer ? { id: String(co.customer._id), name: co.customer.name, phone: co.customer.phone || "" } : null,
      },
    };
  });
}

export async function listOrders(query) {
  const filter = { historyClearedAt: null };
  if (query.status) filter.status = query.status;
  if (query.yantraId) filter.yantraId = new mongoose.Types.ObjectId(query.yantraId);
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ orderNumber: pattern }, { customer: pattern }];
  }
  const paging = pageParams(query);
  const [items, total] = await Promise.all([
    Order.find(filter, FIELDS)
      .sort(sortSpec(query.sort, ["createdAt", "orderNumber", "quantity", "status"]))
      .skip(paging.skip)
      .limit(paging.limit)
      .populate({ path: "yantraId", select: "name code image" })
      .lean(),
    Order.countDocuments(filter),
  ]);
  return pageResult(await withCustomerOrders(items.map(shapeOrder)), total, paging);
}

export async function getOrder(id) {
  const order = await Order.findById(id, FIELDS).populate({ path: "yantraId", select: "name code image size" }).populate({ path: "createdBy", select: "name" }).lean();
  if (!order) throw ApiError.notFound("Order not found");
  const plain = { ...order, yantraId: order.yantraId?._id ?? order.yantraId };
  const [requirements, movements] = await Promise.all([getOrderRequirements(plain), recentMovements({ orderId: order._id }, 50)]);
  const [shaped] = await withCustomerOrders([shapeOrder(order)]);
  return { ...shaped, requirements, movements, allowedTransitions: ORDER_TRANSITIONS[order.status] };
}

export async function createOrder(data, ctx) {
  const { customerId, newCustomer, ...fields } = data;
  const yantra = await Yantra.findOne({ _id: data.yantraId, archivedAt: null }, { name: 1, sellingPrice: 1 }).lean();
  if (!yantra) throw ApiError.badRequest("Choose an existing yantra design");
  const order = await withTransaction(async (session) => {
    const orderNumber = await nextCode("ORD", session);
    if (customerId || newCustomer) {
      const customer = await resolveCustomerInSession(session, { customerId, ...newCustomer }, ctx);
      const orderNo = await nextCustomerOrderNo(session);
      const rate = yantra.sellingPrice ?? 0;
      await CustomerOrder.create(
        [
          {
            orderNo,
            customer: customer._id,
            items: [{ itemType: "Yantra", yantra: yantra._id, name: yantra.name, unit: "pcs", orderedQty: data.quantity, rate }],
            totalAmount: data.quantity * rate,
            notes: data.customer === "Walk-in customer" ? "" : data.customer,
            source: "production",
            productionSentAt: new Date(),
            productionOrderNos: [orderNumber],
            createdBy: ctx.user.id,
            createdByName: ctx.user.name,
          },
        ],
        { session },
      );
      fields.customer = productionLabel(customer, orderNo);
    }
    const [created] = await Order.create([{ ...fields, orderNumber, barcode: orderNumber, createdBy: ctx.user.id }], { session });
    await audit(ctx, "order.create", "Order", created._id, { orderNumber, quantity: data.quantity }, session);
    return created;
  });
  invalidateDashboard();
  return getOrder(String(order._id));
}

export async function updateOrder(id, data, ctx) {
  const order = await Order.findOneAndUpdate({ _id: id, status: "Open", materialsIssuedAt: null }, { $set: data }, { new: true, runValidators: true }).lean();
  if (!order) {
    if (!(await Order.exists({ _id: id }))) throw ApiError.notFound("Order not found");
    throw ApiError.conflict("Only open orders without issued materials can be edited");
  }
  await audit(ctx, "order.update", "Order", id, { fields: Object.keys(data) });
  invalidateDashboard();
  return getOrder(id);
}

export async function deleteOrder(id, ctx) {
  const hasMovements = await StockMovement.exists({ orderId: id });
  if (hasMovements) throw ApiError.conflict("This order has stock movements and cannot be deleted. Cancel it instead.");
  const order = await Order.findOneAndDelete({ _id: id, status: { $in: ["Open", "Cancelled"] }, materialsIssuedAt: null }).lean();
  if (!order) {
    if (!(await Order.exists({ _id: id }))) throw ApiError.notFound("Order not found");
    throw ApiError.conflict("Only open or cancelled orders can be deleted");
  }
  await audit(ctx, "order.delete", "Order", id, { orderNumber: order.orderNumber });
  invalidateDashboard();
}

/** Clears one finished order, or every order in a finished status, from the board. */
export async function clearOrderHistory({ id, status }, ctx) {
  const filter = { historyClearedAt: null, status: status ?? { $in: HISTORY_STATUSES } };
  if (id) filter._id = id;
  const { modifiedCount } = await Order.updateMany(filter, { $set: { historyClearedAt: new Date() } });
  if (id && modifiedCount === 0) {
    if (!(await Order.exists({ _id: id }))) throw ApiError.notFound("Order not found");
    throw ApiError.conflict("Only dispatched or cancelled orders can be cleared from history");
  }
  await audit(ctx, id ? "order.history_clear" : "order.history_bulk_clear", "Order", id ?? null, { status, clearedCount: modifiedCount });
  invalidateDashboard();
  return { clearedCount: modifiedCount, message: `Cleared ${modifiedCount} order${modifiedCount === 1 ? "" : "s"} from history.` };
}

/** Consumes (or issues) every BOM line for an order inside the caller's transaction. */
async function consumeBom(session, order, { type, keyPrefix, note, dealerId }, ctx) {
  const yantra = await Yantra.findById(order.yantraId, { materials: 1 }).session(session).lean();
  if (!yantra) throw ApiError.conflict("The yantra for this order no longer exists");
  const shortages = [];
  for (const component of yantra.materials) {
    try {
      await applyMovementInSession(
        session,
        {
          materialId: component.materialId,
          type,
          quantity: component.quantity * order.quantity,
          orderId: order._id,
          dealerId,
          note,
          idempotencyKey: `${keyPrefix}:${component.materialId}`,
        },
        ctx,
      );
    } catch (error) {
      if (error instanceof ApiError && error.code === "INSUFFICIENT_STOCK") {
        shortages.push(...error.details);
        continue;
      }
      throw error;
    }
  }
  if (shortages.length) {
    throw ApiError.conflict("Not enough stock to cover this order. Restock the highlighted materials first.", {
      code: "INSUFFICIENT_STOCK",
      details: shortages,
    });
  }
}

/** Moves part of an order into its own batch (ORD-034 -> ORD-034-001) so it can progress separately. */
export async function splitOrderInSession(session, order, quantity, ctx) {
  const reduced = await Order.updateOne(
    { _id: order._id, status: order.status, quantity: order.quantity },
    { $inc: { quantity: -quantity } },
    { session },
  );
  if (reduced.modifiedCount !== 1) throw ApiError.conflict("The order was changed by someone else. Refresh and try again.");

  const orderNumber = await nextCode(order.orderNumber.split("-").slice(0, 2).join("-"), session);
  const [batch] = await Order.create(
    [
      {
        orderNumber,
        barcode: orderNumber,
        yantraId: order.yantraId,
        quantity,
        customer: order.customer,
        status: order.status,
        splitFrom: order.orderNumber,
        createdBy: order.createdBy,
        materialsIssuedAt: order.materialsIssuedAt,
        completedAt: order.completedAt,
      },
    ],
    { session },
  );
  await CustomerOrder.updateMany({ productionOrderNos: order.orderNumber }, { $addToSet: { productionOrderNos: orderNumber } }, { session });
  await audit(ctx, "order.split", "Order", batch._id, { from: order.orderNumber, orderNumber, quantity }, session);
  return batch.toObject();
}

export async function changeOrderStatus(orderId, nextStatus, ctx, quantity) {
  const id = await withTransaction(async (session) => {
    let order = await Order.findById(orderId).session(session).lean();
    if (!order) throw ApiError.notFound("Order not found");
    if (!ORDER_TRANSITIONS[order.status].includes(nextStatus)) {
      throw ApiError.conflict(`An order that is ${order.status} cannot move to ${nextStatus}`, { code: "INVALID_TRANSITION" });
    }

    if (quantity > order.quantity) {
      throw ApiError.badRequest(`${order.orderNumber} has only ${order.quantity} units left`);
    }
    if (quantity && quantity < order.quantity) order = await splitOrderInSession(session, order, quantity, ctx);

    const update = { status: nextStatus };
    if (nextStatus === "Completed") {
      update.completedAt = new Date();
      if (!order.materialsIssuedAt) {
        await consumeBom(session, order, { type: "PRODUCTION_USE", keyPrefix: `complete:${order._id}`, note: `Production of ${order.orderNumber}` }, ctx);
        update.materialsIssuedAt = new Date();
      }
      await applyMovementInSession(
        session,
        {
          itemType: "Yantra",
          yantraId: order.yantraId,
          type: "PRODUCTION_IN",
          quantity: order.quantity,
          refType: "Order",
          refId: order._id,
          orderId: order._id,
          note: `Finished from ${order.orderNumber}`,
          idempotencyKey: `prod-in:${order._id}`,
        },
        ctx,
      );
    }
    if (nextStatus === "Dispatched") {
      update.dispatchedAt = new Date();
      await CustomerOrder.updateMany(
        linkedOrderFilter(order),
        { $set: { productionDispatchedAt: update.dispatchedAt } },
        { session },
      );
    }
    if (nextStatus === "Cancelled") {
      update.cancelledAt = new Date();
      // Orders entered on the production board exist only through this order, so they are cancelled together.
      const own = await CustomerOrder.findOne({ productionOrderNos: order.orderNumber, source: "production", status: "pending" })
        .session(session)
        .lean();
      const otherBatches =
        own &&
        (await Order.exists({
          _id: { $ne: order._id },
          orderNumber: { $in: own.productionOrderNos },
          status: { $ne: "Cancelled" },
        }).session(session));
      if (own && !otherBatches) {
        await CustomerOrder.updateOne({ _id: own._id }, { $set: { status: "cancelled" } }, { session });
      }
    }

    const updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status }, { $set: update }, { new: true, session }).lean();
    if (!updated) throw ApiError.conflict("The order was changed by someone else. Refresh and try again.");
    await audit(ctx, "order.status", "Order", order._id, { from: order.status, to: nextStatus }, session);
    return String(order._id);
  });
  invalidateDashboard();
  return getOrder(id);
}

/** Bulk outbound of every BOM material for an order (from the order QR). */
export async function issueOrderMaterials(id, { idempotencyKey, note, dealerId }, ctx) {
  let replayed = false;
  await withTransaction(async (session) => {
    const order = await Order.findById(id).session(session).lean();
    if (!order) throw ApiError.notFound("Order not found");
    if (order.materialsIssuedAt) {
      const previous = await StockMovement.exists({ orderId: order._id, idempotencyKey: { $regex: `^${idempotencyKey}:` } }).session(session);
      if (previous) {
        replayed = true;
        return;
      }
      throw ApiError.conflict("Materials for this order were already issued");
    }
    if (!["Open", "In Production"].includes(order.status)) {
      throw ApiError.conflict(`Materials cannot be issued for a ${order.status.toLowerCase()} order`);
    }
    await consumeBom(
      session,
      order,
      {
        type: "OUTBOUND",
        keyPrefix: idempotencyKey,
        note: note || `Issued for ${order.orderNumber}`,
        dealerId: dealerId ?? (ctx.user.role === "dealer" ? ctx.user.id : null),
      },
      ctx,
    );
    await Order.updateOne({ _id: id }, { $set: { materialsIssuedAt: new Date(), status: "In Production" } }, { session });
    await audit(ctx, "order.issue_materials", "Order", id, { idempotencyKey }, session);
  });
  if (!replayed) invalidateDashboard();
  return { ...(await getOrder(id)), replayed };
}
