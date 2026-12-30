import { Customer } from "../models/Customer.js";
import { CustomerOrder, CUSTOMER_ORDER_STATUSES } from "../models/CustomerOrder.js";
import { Material } from "../models/Material.js";
import { Order, ACTIVE_STATUSES, ORDER_STATUSES } from "../models/Order.js";
import { Sale } from "../models/Sale.js";
import { StockMovement } from "../models/StockMovement.js";
import { Yantra } from "../models/Yantra.js";
import { getEnv } from "../config/env.js";
import { toId } from "./context.js";
import { getInventoryAlerts, getOrderRequirements, getPlannedDemand } from "./planning.service.js";

let cache = null;

/** Called after every write that changes inventory, orders or movements. */
export function invalidateDashboard() {
  cache = null;
}

const TREND_DAYS = 14;

async function movementTrend() {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (TREND_DAYS - 1));

  const rows = await StockMovement.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, type: "$type" },
        count: { $sum: 1 },
        quantity: { $sum: { $abs: "$quantity" } },
      },
    },
  ]);

  const days = [];
  for (let index = 0; index < TREND_DAYS; index += 1) {
    const day = new Date(since);
    day.setUTCDate(since.getUTCDate() + index);
    days.push({ date: day.toISOString().slice(0, 10), inbound: 0, outbound: 0 });
  }
  const byDay = new Map(days.map((day) => [day.date, day]));
  for (const row of rows) {
    const day = byDay.get(row._id.day);
    if (!day) continue;
    if (row._id.type === "INBOUND" || row._id.type === "PRODUCTION_IN" || row._id.type === "RETURN") day.inbound += row.count;
    else if (row._id.type === "OUTBOUND" || row._id.type === "PRODUCTION_USE") day.outbound += row.count;
  }
  return days;
}

async function salesTrend() {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (TREND_DAYS - 1));

  const rows = await Sale.aggregate([
    { $match: { status: "COMPLETED", createdAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        count: { $sum: 1 },
        revenue: { $sum: "$grandTotal" },
      },
    },
  ]);

  const days = [];
  for (let index = 0; index < TREND_DAYS; index += 1) {
    const day = new Date(since);
    day.setUTCDate(since.getUTCDate() + index);
    days.push({ date: day.toISOString().slice(0, 10), count: 0, revenue: 0 });
  }
  const byDay = new Map(days.map((d) => [d.date, d]));
  for (const row of rows) {
    const day = byDay.get(row._id);
    if (day) {
      day.count = row.count;
      day.revenue = Math.round(row.revenue * 100) / 100;
    }
  }
  return days;
}

async function buildSummary() {
  const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
  const [materials, allYantras, latestOrders, statusRows, alerts, demand, trend, sTrend, recentYantras, movementsToday, salesTodayAgg, customerCount, custStatusRows, latestCustomerOrders, pendingCustOrders] = await Promise.all([
    Material.find({ archivedAt: null }, { name: 1, code: 1, unit: 1, stock: 1, minimumStock: 1 }).sort({ name: 1 }).lean(),
    Yantra.find({ archivedAt: null }, { name: 1, code: 1, stock: 1 }).sort({ name: 1 }).lean(),
    Order.find({ historyClearedAt: null }, { orderNumber: 1, yantraId: 1, quantity: 1, customer: 1, status: 1, createdAt: 1, materialsIssuedAt: 1 })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate({ path: "yantraId", select: "name code" })
      .lean(),
    Order.aggregate([{ $match: { historyClearedAt: null } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    getInventoryAlerts(),
    getPlannedDemand(),
    movementTrend(),
    salesTrend(),
    Yantra.find({ archivedAt: null }, { name: 1, code: 1, size: 1, image: 1, materials: 1, stock: 1 }).sort({ createdAt: -1 }).limit(4).lean(),
    StockMovement.countDocuments({ createdAt: { $gte: todayStart } }),
    Sale.aggregate([
      { $match: { status: "COMPLETED", createdAt: { $gte: todayStart } } },
      { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: "$grandTotal" } } },
    ]),
    Customer.countDocuments({ archivedAt: null }),
    CustomerOrder.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    CustomerOrder.find({}, { orderNo: 1, customer: 1, status: 1, totalAmount: 1, deliveredAmount: 1, items: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate({ path: "customer", select: "name phone" })
      .lean(),
    CustomerOrder.find({ status: { $in: ["pending", "partial"] } }, { items: 1 }).lean(),
  ]);

  const yantraCount = allYantras.length;
  const productDemandMap = new Map();
  for (const co of pendingCustOrders) {
    for (const item of co.items ?? []) {
      const pending = Math.max(0, (item.orderedQty ?? 0) - (item.deliveredQty ?? 0));
      if (pending <= 0) continue;
      const key = String(item.itemId);
      productDemandMap.set(key, (productDemandMap.get(key) ?? 0) + pending);
    }
  }

  const statusCounts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0]));
  for (const row of statusRows) statusCounts[row._id] = row.count;

  const custStatusCounts = Object.fromEntries(CUSTOMER_ORDER_STATUSES.map((s) => [s, 0]));
  for (const row of custStatusRows) custStatusCounts[row._id] = row.count;

  const featured = await Order.findOne({ status: { $in: ACTIVE_STATUSES }, materialsIssuedAt: null }).sort({ createdAt: 1 }).populate({ path: "yantraId", select: "name code" }).lean();
  const featuredOrder = featured
    ? {
        id: String(featured._id),
        orderNumber: featured.orderNumber,
        quantity: featured.quantity,
        customer: featured.customer,
        status: featured.status,
        yantra: featured.yantraId ? { id: String(featured.yantraId._id), name: featured.yantraId.name } : null,
        requirements: await getOrderRequirements({ ...featured, yantraId: featured.yantraId?._id }),
      }
    : null;

  return {
    generatedAt: new Date().toISOString(),
    metrics: {
      yantras: yantraCount,
      materials: materials.length,
      openOrders: statusCounts.Open + statusCounts["In Production"],
      alerts: alerts.length,
      customers: customerCount,
      pendingCustomerOrders: custStatusCounts.pending + custStatusCounts.partial,
      criticalAlerts: alerts.filter((alert) => alert.severity === "Critical").length,
      movementsToday,
      salesToday: salesTodayAgg[0]?.count ?? 0,
      salesRevenueToday: Math.round((salesTodayAgg[0]?.revenue ?? 0) * 100) / 100,
    },
    alerts: alerts.slice(0, 5),
    featuredOrder,
    latestOrders: latestOrders.map((order) => ({
      id: String(order._id),
      orderNumber: order.orderNumber,
      quantity: order.quantity,
      customer: order.customer,
      status: order.status,
      createdAt: order.createdAt,
      yantra: order.yantraId ? { id: String(order.yantraId._id), name: order.yantraId.name, code: order.yantraId.code } : null,
    })),
    latestCustomerOrders: latestCustomerOrders.map((co) => ({
      id: String(co._id),
      orderNo: co.orderNo,
      status: co.status,
      totalAmount: co.totalAmount,
      deliveredAmount: co.deliveredAmount,
      itemCount: co.items?.length ?? 0,
      createdAt: co.createdAt,
      customer: co.customer ? { id: String(co.customer._id), name: co.customer.name, phone: co.customer.phone } : null,
    })),
    yantras: recentYantras.map((yantra) => ({ ...toId(yantra), materialCount: yantra.materials.length, materials: undefined })),
    charts: {
      stockLevels: materials
        .map((material) => {
          const d = demand[String(material._id)] ?? 0;
          const label = material.name.length > 14 ? `${material.name.slice(0, 13)}…` : material.name;
          return {
            name: material.name,
            label,
            code: material.code,
            unit: material.unit,
            stock: material.stock,
            minimumStock: material.minimumStock,
            demand: d,
            _priority:
              (d > material.stock ? 3 : 0) +
              (material.stock <= material.minimumStock ? 2 : 0) +
              (d > 0 ? 1 : 0),
          };
        })
        .sort((a, b) => b._priority - a._priority || b.demand - a.demand || b.stock - a.stock)
        .slice(0, 10)
        .map(({ _priority, ...rest }) => rest),
      productStockLevels: allYantras
        .map((yantra) => {
          const d = productDemandMap.get(String(yantra._id)) ?? 0;
          const label = yantra.name.length > 14 ? `${yantra.name.slice(0, 13)}…` : yantra.name;
          return {
            name: yantra.name,
            label,
            code: yantra.code,
            unit: "pcs",
            stock: yantra.stock ?? 0,
            minimumStock: 0,
            demand: d,
          };
        })
        .sort((a, b) => b.demand - a.demand || b.stock - a.stock)
        .slice(0, 10),
      movementTrend: trend,
      salesTrend: sTrend,
      orderStatus: ORDER_STATUSES.map((status) => ({ status, count: statusCounts[status] })),
      customerOrderStatus: CUSTOMER_ORDER_STATUSES.map((status) => ({ status, count: custStatusCounts[status] })),
    },
  };
}

/** Dashboard summary, cached briefly because it runs several aggregations. */
export async function getDashboardSummary() {
  const ttl = getEnv().DASHBOARD_CACHE_SECONDS * 1000;
  if (cache && cache.expires > Date.now()) return cache.value;
  const pending = cache?.pending ?? buildSummary();
  cache = { pending, expires: 0 };
  try {
    const value = await pending;
    if (cache?.pending === pending) cache = { value, expires: Date.now() + ttl };
    return value;
  } catch (error) {
    cache = null;
    throw error;
  }
}
