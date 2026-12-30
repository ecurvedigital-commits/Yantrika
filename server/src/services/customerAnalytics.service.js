import { Customer } from "../models/Customer.js";
import { CustomerOrder } from "../models/CustomerOrder.js";

function dateFilterForRange({ range, from, to }) {
  const now = new Date();
  if (range === "this_month") {
    return { $gte: new Date(now.getFullYear(), now.getMonth(), 1) };
  }
  if (range === "last_30_days") {
    return { $gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) };
  }
  if (range === "this_year") {
    return { $gte: new Date(now.getFullYear(), 0, 1) };
  }
  if (range === "custom" && (from || to)) {
    const f = {};
    if (from) f.$gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      f.$lte = end;
    }
    return Object.keys(f).length ? f : null;
  }
  return null;
}

export async function getCustomerAnalytics({ range = "all", from, to, limit = 10 } = {}) {
  const dateMatch = dateFilterForRange({ range, from, to });
  const orderMatch = { status: { $ne: "cancelled" } };
  if (dateMatch) orderMatch.createdAt = dateMatch;

  const [totalCustomers, perCustomer, overallStats] = await Promise.all([
    Customer.countDocuments({ archivedAt: null }),
    CustomerOrder.aggregate([
      { $match: orderMatch },
      {
        $addFields: {
          orderPendingValue: {
            $sum: {
              $map: {
                input: "$items",
                as: "it",
                in: {
                  $multiply: [
                    { $max: [{ $subtract: ["$$it.orderedQty", "$$it.deliveredQty"] }, 0] },
                    "$$it.rate",
                  ],
                },
              },
            },
          },
        },
      },
      {
        $group: {
          _id: "$customer",
          ordersCount: { $sum: 1 },
          totalValue: { $sum: "$totalAmount" },
          deliveredValue: { $sum: "$deliveredAmount" },
          pendingValue: { $sum: "$orderPendingValue" },
          lastOrderDate: { $max: "$createdAt" },
        },
      },
      {
        $lookup: {
          from: Customer.collection.name,
          localField: "_id",
          foreignField: "_id",
          as: "cust",
        },
      },
      { $unwind: { path: "$cust", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          name: { $ifNull: ["$cust.name", "Unknown Customer"] },
          phone: { $ifNull: ["$cust.phone", ""] },
          ordersCount: 1,
          totalValue: 1,
          deliveredValue: 1,
          pendingValue: 1,
          lastOrderDate: 1,
        },
      },
      { $sort: { ordersCount: -1, totalValue: -1 } },
      ...(limit === "all" ? [] : [{ $limit: limit }]),
    ]),
    CustomerOrder.aggregate([
      { $match: orderMatch },
      {
        $addFields: {
          orderPendingValue: {
            $sum: {
              $map: {
                input: "$items",
                as: "it",
                in: {
                  $multiply: [
                    { $max: [{ $subtract: ["$$it.orderedQty", "$$it.deliveredQty"] }, 0] },
                    "$$it.rate",
                  ],
                },
              },
            },
          },
        },
      },
      {
        $group: {
          _id: "$customer",
          ordersCount: { $sum: 1 },
          totalValue: { $sum: "$totalAmount" },
          pendingValue: { $sum: "$orderPendingValue" },
        },
      },
      {
        $group: {
          _id: null,
          activeCustomers: { $sum: 1 },
          repeatCustomers: { $sum: { $cond: [{ $gte: ["$ordersCount", 2] }, 1, 0] } },
          totalOrders: { $sum: "$ordersCount" },
          totalRevenue: { $sum: "$totalValue" },
          totalPendingValue: { $sum: "$pendingValue" },
        },
      },
    ]),
  ]);

  if (limit === "all") {
    const ranked = new Set(perCustomer.map((c) => c.id));
    const others = await Customer.find({ archivedAt: null }, { name: 1, phone: 1 }).sort({ name: 1 }).lean();
    for (const c of others) {
      if (ranked.has(String(c._id))) continue;
      perCustomer.push({
        id: String(c._id),
        name: c.name,
        phone: c.phone || "",
        ordersCount: 0,
        totalValue: 0,
        deliveredValue: 0,
        pendingValue: 0,
        lastOrderDate: null,
      });
    }
  }

  const stats = overallStats[0] || {
    activeCustomers: 0,
    repeatCustomers: 0,
    totalOrders: 0,
    totalRevenue: 0,
    totalPendingValue: 0,
  };

  return {
    kpis: {
      totalCustomers,
      activeCustomers: stats.activeCustomers,
      repeatCustomers: stats.repeatCustomers,
      averageOrderValue: stats.totalOrders > 0 ? stats.totalRevenue / stats.totalOrders : 0,
      totalPendingValue: stats.totalPendingValue,
      totalRevenue: stats.totalRevenue,
    },
    topCustomers: perCustomer,
  };
}
