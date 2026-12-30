import mongoose from "mongoose";
import { Customer } from "../models/Customer.js";
import { CustomerOrder } from "../models/CustomerOrder.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { toId } from "./context.js";
import { withFulfilment } from "./customerLink.service.js";

export async function listCustomers(query) {
  const filter = { archivedAt: query.archived ? { $ne: null } : null };
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ name: pattern }, { phone: pattern }, { email: pattern }];
  }

  const paging = pageParams(query);
  const sortFieldMap = {
    name: { name: 1 },
    "-name": { name: -1 },
    totalOrders: { totalOrders: 1, name: 1 },
    "-totalOrders": { totalOrders: -1, name: 1 },
    totalValue: { totalValue: 1, name: 1 },
    "-totalValue": { totalValue: -1, name: 1 },
    pendingQty: { pendingQty: 1, name: 1 },
    "-pendingQty": { pendingQty: -1, name: 1 },
    lastOrderDate: { lastOrderDate: 1, name: 1 },
    "-lastOrderDate": { lastOrderDate: -1, name: 1 },
    createdAt: { createdAt: 1 },
    "-createdAt": { createdAt: -1 },
  };
  const sortStage = sortFieldMap[query.sort] || { name: 1 };

  const [aggResult, total] = await Promise.all([
    Customer.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: CustomerOrder.collection.name,
          let: { cid: "$_id" },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ["$customer", "$$cid"] }, { $ne: ["$status", "cancelled"] }] } } },
            {
              $project: {
                totalAmount: 1,
                createdAt: 1,
                pendingQty: {
                  $sum: {
                    $map: {
                      input: "$items",
                      as: "it",
                      in: { $max: [{ $subtract: ["$$it.orderedQty", "$$it.deliveredQty"] }, 0] },
                    },
                  },
                },
              },
            },
          ],
          as: "orders",
        },
      },
      {
        $addFields: {
          totalOrders: { $size: "$orders" },
          totalValue: { $ifNull: [{ $sum: "$orders.totalAmount" }, 0] },
          pendingQty: { $ifNull: [{ $sum: "$orders.pendingQty" }, 0] },
          lastOrderDate: { $max: "$orders.createdAt" },
        },
      },
      { $project: { orders: 0 } },
      { $sort: sortStage },
      { $skip: paging.skip },
      { $limit: paging.limit },
    ]),
    Customer.countDocuments(filter),
  ]);

  return pageResult(aggResult.map(toId), total, paging);
}

export async function getCustomerDetail(id) {
  const customer = await Customer.findById(id).lean();
  if (!customer) throw ApiError.notFound("Customer not found");

  const orders = await CustomerOrder.find({ customer: id }).sort({ createdAt: -1 }).lean();

  let totalOrders = 0;
  let totalOrderedQty = 0;
  let deliveredQty = 0;
  let pendingQty = 0;
  let totalAmount = 0;
  let deliveredValue = 0;
  let pendingValue = 0;

  for (const ord of orders) {
    if (ord.status === "cancelled") continue;
    totalOrders += 1;
    totalAmount += ord.totalAmount || 0;
    deliveredValue += ord.deliveredAmount || 0;
    for (const it of ord.items) {
      totalOrderedQty += it.orderedQty || 0;
      deliveredQty += it.deliveredQty || 0;
      const pend = Math.max(0, (it.orderedQty || 0) - (it.deliveredQty || 0));
      pendingQty += pend;
      pendingValue += pend * (it.rate || 0);
    }
  }

  return {
    customer: toId(customer),
    summary: {
      totalOrders,
      totalOrderedQty,
      deliveredQty,
      pendingQty,
      totalAmount,
      deliveredValue,
      pendingValue,
    },
    orders: await withFulfilment(orders.map((o) => ({
      ...toId(o),
      items: o.items.map((it) => ({
        ...toId(it),
        material: it.material ? String(it.material) : null,
        yantra: it.yantra ? String(it.yantra) : null,
        pendingQty: Math.max(0, (it.orderedQty || 0) - (it.deliveredQty || 0)),
        amount: (it.orderedQty || 0) * (it.rate || 0),
        deliveries: (it.deliveries || []).map(toId),
      })),
    }))),
  };
}

function normalizeAddresses(addresses, fallbackAddress) {
  const list = Array.isArray(addresses) && addresses.length > 0
    ? addresses
    : fallbackAddress
      ? [{ label: "Primary", line1: fallbackAddress, address: fallbackAddress }]
      : [];

  return list
    .map((a) => {
      const formatted =
        a.address?.trim() ||
        [a.line1, a.city, a.state && a.pincode ? `${a.state} - ${a.pincode}` : a.state || a.pincode, a.country]
          .filter(Boolean)
          .join(", ");
      if (!formatted) return null;
      return {
        label: (a.label || "Primary").trim(),
        line1: (a.line1 || "").trim(),
        city: (a.city || "").trim(),
        state: (a.state || "").trim(),
        pincode: (a.pincode || "").trim(),
        country: (a.country || "India").trim(),
        address: formatted,
      };
    })
    .filter(Boolean);
}

export async function createCustomer(data, ctx) {
  let duplicatePhone = false;
  if (data.phone) {
    duplicatePhone = Boolean(await Customer.exists({ phone: data.phone, archivedAt: null }));
  }
  const normalized = normalizeAddresses(data.addresses, data.address);
  const payload = {
    ...data,
    addresses: normalized,
    address: normalized[0]?.address || data.address || "",
  };
  const created = await Customer.create(payload);
  await audit(ctx, "customer.create", "Customer", created._id, { name: created.name });
  return { customer: toId(created.toObject()), duplicatePhone };
}

export async function updateCustomer(id, data, ctx) {
  let duplicatePhone = false;
  if (data.phone) {
    duplicatePhone = Boolean(
      await Customer.exists({ phone: data.phone, archivedAt: null, _id: { $ne: new mongoose.Types.ObjectId(id) } }),
    );
  }
  const payload = { ...data };
  if (Array.isArray(payload.addresses)) {
    const normalized = normalizeAddresses(payload.addresses, payload.address);
    payload.addresses = normalized;
    payload.address = normalized[0]?.address || "";
  }
  const updated = await Customer.findByIdAndUpdate(id, { $set: payload }, { new: true, runValidators: true }).lean();
  if (!updated) throw ApiError.notFound("Customer not found");
  await audit(ctx, "customer.update", "Customer", id, { fields: Object.keys(payload) });
  return { customer: toId(updated), duplicatePhone };
}

export async function deleteOrArchiveCustomer(id, ctx) {
  const hasOrders = await CustomerOrder.exists({ customer: id });
  if (hasOrders) {
    const archived = await Customer.findByIdAndUpdate(
      id,
      { $set: { isActive: false, archivedAt: new Date() } },
      { new: true },
    ).lean();
    if (!archived) throw ApiError.notFound("Customer not found");
    await audit(ctx, "customer.archive", "Customer", id);
    return { action: "archived", customer: toId(archived), message: "Customer has orders, so they were archived." };
  }
  const deleted = await Customer.findByIdAndDelete(id).lean();
  if (!deleted) throw ApiError.notFound("Customer not found");
  await audit(ctx, "customer.delete", "Customer", id, { name: deleted.name });
  return { action: "deleted", message: "Customer deleted permanently." };
}

export async function restoreCustomer(id, ctx) {
  const restored = await Customer.findByIdAndUpdate(
    id,
    { $set: { isActive: true, archivedAt: null } },
    { new: true },
  ).lean();
  if (!restored) throw ApiError.notFound("Customer not found");
  await audit(ctx, "customer.restore", "Customer", id);
  return toId(restored);
}
