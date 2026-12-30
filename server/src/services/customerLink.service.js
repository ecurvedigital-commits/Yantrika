import { Customer } from "../models/Customer.js";
import { CustomerOrder } from "../models/CustomerOrder.js";
import { nextCode } from "../models/Counter.js";
import { Material } from "../models/Material.js";
import { ACTIVE_STATUSES, Order } from "../models/Order.js";
import { Yantra } from "../models/Yantra.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { roundQty } from "./context.js";

export const WALK_IN_NAME = "Walk-in Customer";

const money = (v) => Math.round(v * 100) / 100;
const isWalkInName = (name) => /^walk-?\s?in(\s+customer)?$/i.test(name);

/** Matches a phone however it was typed: +91 98378-27450 and 9837827450 are the same number. */
function phoneFilter(phone) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return phone;
  return new RegExp(`${digits.slice(-10).split("").join("\\D*")}\\D*$`);
}

/**
 * Finds the customer a bill or order belongs to, creating the record when they are new.
 * Phone identifies a person; a bare name is only reused when it is unambiguous. Bills
 * with no details at all share a single "Walk-in Customer" record.
 */
export async function resolveCustomerInSession(session, { customerId, name, phone }, ctx) {
  if (customerId) {
    const selected = await Customer.findById(customerId).session(session).lean();
    if (!selected) throw ApiError.badRequest("Selected customer not found");
    return selected;
  }

  const cleanName = (name || "").trim() || WALK_IN_NAME;
  const cleanPhone = (phone || "").trim();

  if (cleanPhone) {
    const byPhone = await Customer.findOne({ archivedAt: null, phone: phoneFilter(cleanPhone) })
      .sort({ createdAt: 1 })
      .session(session)
      .lean();
    if (byPhone && isWalkInName(byPhone.name) && !isWalkInName(cleanName)) {
      // First visit gave only a number; now we know who it is.
      await Customer.updateOne({ _id: byPhone._id }, { $set: { name: cleanName } }, { session });
      return { ...byPhone, name: cleanName };
    }
    if (byPhone) return byPhone;
  } else {
    const walkIn = isWalkInName(cleanName);
    const lookup = walkIn ? WALK_IN_NAME : cleanName;
    const sameName = await Customer.find({ archivedAt: null, name: new RegExp(`^${escapeRegex(lookup)}$`, "i") })
      .sort({ createdAt: 1 })
      .session(session)
      .lean();
    const match = sameName.find((c) => !c.phone) ?? (!walkIn && sameName.length === 1 ? sameName[0] : null);
    if (match) return match;
  }

  const [created] = await Customer.create(
    [{ name: isWalkInName(cleanName) ? WALK_IN_NAME : cleanName, phone: cleanPhone }],
    { session },
  );
  await audit(ctx, "customer.create", "Customer", created._id, { name: created.name, auto: true }, session);
  return created.toObject();
}

export async function nextCustomerOrderNo(session) {
  const seq = Number((await nextCode("CUST_ORD", session)).split("-").pop());
  return `ORD-${String(seq).padStart(6, "0")}`;
}

/** Text shown on production cards. The order number in it is also used to link the two orders. */
export function productionLabel(customer, orderNo) {
  return `${customer.name.slice(0, 70)}${customer.phone ? ` (${customer.phone})` : ""} · ${orderNo}`;
}

export function computeOrderState(items, currentStatus) {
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

  if (currentStatus === "cancelled") return { status: "cancelled", totalAmount, deliveredAmount };
  const status = items.length > 0 && allDelivered ? "delivered" : anyDelivered ? "partial" : "pending";
  return { status, totalAmount, deliveredAmount };
}

/** The customer order a production order was made for, if any. */
export function linkedOrderFilter(productionOrder) {
  const match = productionOrder.customer?.match(/\b(ORD-\d{6})\b/);
  const or = [{ productionOrderNos: productionOrder.orderNumber }];
  if (match) or.push({ orderNo: match[1] });
  return { $or: or };
}

/** Production orders made for each customer order, keyed by customer order number. */
export async function productionByOrderNo(customerOrders, session = null) {
  const result = new Map(customerOrders.map((co) => [co.orderNo, []]));
  if (customerOrders.length === 0) return result;
  const numbers = customerOrders.flatMap((co) => co.productionOrderNos || []);
  const production = await Order.find(
    { $or: [{ orderNumber: { $in: numbers } }, { customer: new RegExp(`\\b(${customerOrders.map((co) => co.orderNo).join("|")})\\b`) }] },
    { orderNumber: 1, yantraId: 1, status: 1, quantity: 1, customer: 1, dispatchedAt: 1 },
  )
    .session(session)
    .lean();
  for (const co of customerOrders) {
    const own = new Set(co.productionOrderNos || []);
    result.set(co.orderNo, production.filter((po) => own.has(po.orderNumber) || po.customer?.includes(co.orderNo)));
  }
  return result;
}

/**
 * Adds to every line what can be delivered from stock now (availableQty), what is still
 * being made (inProductionQty) and what nobody is making yet (shortageQty).
 */
export async function withFulfilment(shapedOrders, session = null) {
  const items = shapedOrders.flatMap((o) => o.items);
  const ids = (key) => [...new Set(items.map((it) => it[key]).filter(Boolean).map(String))];
  const yantras = await Yantra.find({ _id: { $in: ids("yantra") } }, { stock: 1, sellingPrice: 1 }).session(session).lean();
  const materials = await Material.find({ _id: { $in: ids("material") } }, { stock: 1, sellingPrice: 1 }).session(session).lean();
  const production = await productionByOrderNo(shapedOrders, session);
  const priceById = new Map([...yantras, ...materials].map((d) => [String(d._id), d.sellingPrice ?? 0]));
  const stockById = new Map([...yantras, ...materials].map((d) => [String(d._id), d.stock ?? 0]));

  return shapedOrders.map((order) => {
    const linked = production.get(order.orderNo);
    const dispatched = linked.filter((po) => po.status === "Dispatched");
    const making = new Map();
    for (const po of linked) {
      if (!ACTIVE_STATUSES.includes(po.status)) continue;
      making.set(String(po.yantraId), (making.get(String(po.yantraId)) ?? 0) + po.quantity);
    }
    const stockLeft = new Map(stockById);
    const take = (map, key, wanted) => {
      const qty = roundQty(Math.max(0, Math.min(wanted, map.get(key) ?? 0)));
      map.set(key, (map.get(key) ?? 0) - qty);
      return qty;
    };

    return {
      ...order,
      productionDispatchedAt: order.productionDispatchedAt || dispatched[0]?.dispatchedAt || null,
      items: order.items.map((it) => {
        const key = String(it.yantra || it.material);
        const availableQty = take(stockLeft, key, it.pendingQty);
        const inProductionQty = it.yantra ? take(making, key, it.pendingQty) : 0;
        const prodStatus = inProductionQty > 0
          ? "In Production"
          : it.yantra && dispatched.some((po) => String(po.yantraId) === key)
            ? "Dispatched"
            : null;
        return {
          ...it,
          availableQty,
          inProductionQty,
          shortageQty: it.yantra ? roundQty(Math.max(0, it.pendingQty - availableQty - inProductionQty)) : 0,
          prodStatus,
          // What the line is charged at after an edit: the product price, unless part of it is already delivered.
          currentRate: it.deliveredQty > 0 ? it.rate : (priceById.get(key) ?? it.rate),
          readyToDeliver: availableQty > 0,
        };
      }),
    };
  });
}

/**
 * Puts a completed POS sale on the customer's account. Lines billed from a production
 * order fulfil the customer order it was made for; everything else becomes a delivered
 * order carrying the net amount paid. Stock has already moved with the sale.
 */
export async function recordSaleOnCustomer(session, { sale, customer, productionOrders }, ctx) {
  const delivery = (qty) => ({
    qty,
    note: `POS ${sale.invoiceNumber}`,
    date: new Date(),
    deliveredBy: ctx.user.id,
    deliveredByName: ctx.user.name,
    sale: sale._id,
  });
  const gross = sale.subtotal + sale.taxTotal;
  const netFactor = gross > 0 ? sale.grandTotal / gross : 0;
  const items = [];

  for (const line of sale.lines) {
    let remaining = line.qty;
    const productionOrder = productionOrders.get(String(line.itemId));

    if (productionOrder) {
      const order = await CustomerOrder.findOne({
        ...linkedOrderFilter(productionOrder),
        customer: customer._id,
        status: { $in: ["pending", "partial"] },
      }).session(session);
      if (order) {
        for (const item of order.items) {
          if (String(item.yantra) !== String(line.itemId)) continue;
          const qty = roundQty(Math.min(remaining, item.orderedQty - item.deliveredQty));
          if (qty <= 0) continue;
          item.deliveredQty = roundQty(item.deliveredQty + qty);
          item.deliveries.push(delivery(qty));
          remaining = roundQty(remaining - qty);
        }
        order.set(computeOrderState(order.items, order.status));
        await order.save({ session });
      }
    }

    if (remaining > 0) {
      items.push({
        itemType: "Yantra",
        yantra: line.itemId,
        name: line.name,
        unit: line.unit,
        orderedQty: remaining,
        deliveredQty: remaining,
        rate: (line.lineTotal * netFactor) / line.qty,
        deliveries: [delivery(remaining)],
      });
    }
  }

  if (items.length === 0) return;
  const { status, totalAmount } = computeOrderState(items, "pending");
  await CustomerOrder.create(
    [
      {
        orderNo: await nextCustomerOrderNo(session),
        customer: customer._id,
        items,
        status,
        totalAmount: money(totalAmount),
        deliveredAmount: money(totalAmount),
        notes: `POS invoice ${sale.invoiceNumber}`,
        source: "pos",
        sale: sale._id,
        invoiceNumber: sale.invoiceNumber,
        createdBy: ctx.user.id,
        createdByName: ctx.user.name,
      },
    ],
    { session },
  );
}

/**
 * Mirrors a POS return on the customer's account. POS orders shrink (or are cancelled when
 * nothing is left); customer orders that the sale fulfilled become pending again.
 */
export async function reverseSaleOnCustomer(session, saleId, returnedLines) {
  const orders = await CustomerOrder.find({
    "items.deliveries.sale": saleId,
    status: { $ne: "cancelled" },
  }).session(session);
  orders.sort((a, b) => Number(b.source === "pos") - Number(a.source === "pos"));

  const outstanding = new Map(returnedLines.map((l) => [String(l.itemId), l.qty]));
  for (const order of orders) {
    const isPos = order.source === "pos";
    const plan = [];
    for (const item of order.items) {
      for (const entry of item.deliveries) {
        if (String(entry.sale) !== String(saleId)) continue;
        const left = outstanding.get(String(item.yantra)) ?? 0;
        const qty = roundQty(Math.min(left, entry.qty));
        if (qty <= 0) continue;
        outstanding.set(String(item.yantra), roundQty(left - qty));
        plan.push({ item, entry, qty });
      }
    }
    if (plan.length === 0) continue;

    const returnedQty = plan.reduce((sum, p) => sum + p.qty, 0);
    const orderQty = order.items.reduce((sum, it) => sum + it.orderedQty, 0);
    if (isPos && roundQty(orderQty - returnedQty) <= 0) {
      // Keep the lines so the cancelled order still shows what was returned.
      order.status = "cancelled";
    } else {
      for (const { item, entry, qty } of plan) {
        item.deliveredQty = roundQty(item.deliveredQty - qty);
        if (isPos) item.orderedQty = roundQty(item.orderedQty - qty);
        entry.qty = roundQty(entry.qty - qty);
        if (entry.qty <= 0) item.deliveries.pull(entry._id);
      }
      if (isPos) {
        for (const item of [...order.items]) if (item.orderedQty <= 0) order.items.pull(item._id);
      }
      const state = computeOrderState(order.items, order.status);
      order.set(isPos ? { ...state, totalAmount: money(state.totalAmount), deliveredAmount: money(state.deliveredAmount) } : state);
    }
    await order.save({ session });
  }
}
