import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Boxes, ClipboardList, QrCode, ShoppingBag, Sparkles, UserCheck } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { CountUp } from "../components/CountUp.jsx";
import { LottieBadge } from "../components/LottieBadge.jsx";
import { MiniSparkBars } from "../components/MiniSparkBars.jsx";
import { PageHeader, Panel, PrimaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

const STATUS_COLORS = {
  Open: "#6366f1",
  "In Production": "#0ea5e9",
  Completed: "#10b981",
  Dispatched: "#8b5cf6",
  Cancelled: "#94a3b8",
};

const CUST_STATUS_COLORS = {
  pending: "#f59e0b",
  partial: "#0ea5e9",
  delivered: "#10b981",
  cancelled: "#f43f5e",
};

function StockTooltip({ active, payload, showMinimum = true }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const unit = item.unit || "pcs";
  const shortage = Math.max(0, (item.demand ?? 0) - (item.stock ?? 0));
  const isLow = showMinimum && (item.stock ?? 0) <= (item.minimumStock ?? 0);

  return (
    <div className="min-w-[200px] rounded-2xl border border-slate-700/60 bg-slate-900/95 p-3 text-xs text-slate-100 shadow-xl backdrop-blur">
      <div className="mb-2 border-b border-slate-700/70 pb-1.5">
        <p className="font-bold text-white">{item.name}</p>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{item.code}</p>
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-indigo-300">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
            Available Stock
          </span>
          <span className="font-bold text-white">
            {Number(item.stock ?? 0).toLocaleString("en-IN")} {unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-sky-300">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            Order Demand
          </span>
          <span className="font-bold text-white">
            {Number(item.demand ?? 0).toLocaleString("en-IN")} {unit}
          </span>
        </div>
        {showMinimum ? (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Min. Alert Level
            </span>
            <span className="font-bold text-white">
              {Number(item.minimumStock ?? 0).toLocaleString("en-IN")} {unit}
            </span>
          </div>
        ) : null}
      </div>
      <div className="mt-2 border-t border-slate-700/70 pt-1.5 text-[11px] font-semibold">
        {shortage > 0 ? (
          <span className="text-rose-400">
            Short by {shortage.toLocaleString("en-IN")} {unit}
          </span>
        ) : isLow ? (
          <span className="text-amber-400">Below min. alert level</span>
        ) : (
          <span className="text-emerald-400">Stock healthy</span>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [stockView, setStockView] = useState("materials");
  const { data, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ["dashboard"],
    queryFn: api.dashboard.summary,
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  if (isLoading) return <PageSkeleton />;
  if (error) {
    return (
      <div className="mx-auto max-w-7xl p-6">
        <div className="form-error">{error.message}</div>
      </div>
    );
  }

  const { metrics, alerts, featuredOrder, latestOrders, latestCustomerOrders = [], charts } = data;
  const cards = [
    { label: "Yantra designs", value: metrics.yantras, icon: Sparkles, tone: "indigo", to: "/yantras" },
    { label: "Material types", value: metrics.materials, icon: Boxes, tone: "emerald", to: "/materials" },
    { label: "Open prod. orders", value: metrics.openOrders, icon: ClipboardList, tone: "amber", to: "/orders" },
    { label: "Material alerts", value: metrics.alerts, icon: AlertTriangle, tone: "rose", to: "/alerts" },
    { label: "Customers", value: metrics.customers ?? 0, icon: UserCheck, tone: "sky", to: "/customers" },
    { label: "Pending cust. orders", value: metrics.pendingCustomerOrders ?? 0, icon: ShoppingBag, tone: "indigo", to: "/customer-orders" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Live workshop overview"
        title="Inventory overview"
        description="Real-time material balances, bill-of-materials demand, and QR scan activity."
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/receive">
              <PrimaryButton>Stock IN (GRN)</PrimaryButton>
            </Link>
            <Link to="/pos">
              <PrimaryButton>
                <QrCode className="h-4 w-4" />
                POS Billing
              </PrimaryButton>
            </Link>
          </div>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" aria-label="Inventory summary">
        {cards.map((card) => (
          <Link key={card.label} to={card.to} className="group block">
            <Panel className="p-5 transition hover:-translate-y-0.5">
              <div className="flex items-center justify-between">
                <BubbleIcon icon={card.icon} tone={card.tone} size="md" />
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-500" />
              </div>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.label}
              </p>
              <div className="mt-1 flex items-end justify-between gap-2">
                <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                  <CountUp value={card.value} />
                </p>
                <MiniSparkBars tone={card.tone} />
              </div>
            </Panel>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <Panel className="p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Live Stock vs Order Demand</h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live{dataUpdatedAt ? ` · ${new Date(dataUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {stockView === "materials"
                  ? "Real-time raw material stock compared with open production demand and minimum alert levels."
                  : "Real-time finished yantra stock compared with pending customer orders."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-semibold dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setStockView("materials")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    stockView === "materials"
                      ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-400"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  }`}
                >
                  Raw Materials
                </button>
                <button
                  type="button"
                  onClick={() => setStockView("products")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    stockView === "products"
                      ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-400"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  }`}
                >
                  Finished Products
                </button>
              </div>
              <LottieBadge type="chartRise" className="hidden h-10 w-10 shrink-0 sm:block" />
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />
              Available Stock
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
              Order Demand
            </span>
            {stockView === "materials" ? (
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                Min. Alert Level
              </span>
            ) : null}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stockView === "materials" ? charts.stockLevels : (charts.productStockLevels ?? [])}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} interval={0} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  cursor={{ fill: "rgba(99, 102, 241, 0.08)", radius: 8 }}
                  content={<StockTooltip showMinimum={stockView === "materials"} />}
                />
                <Bar dataKey="stock" name="Available Stock" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="demand" name="Order Demand" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={28} />
                {stockView === "materials" ? (
                  <Bar dataKey="minimumStock" name="Min. Alert Level" fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={28} />
                ) : null}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Order status split</h2>
          <p className="text-xs text-slate-500">Breakdown across all production orders.</p>
          <div className="mt-2 h-52 w-full [&_svg]:outline-none">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.orderStatus.filter((s) => s.count > 0)}
                  dataKey="count"
                  nameKey="status"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={4}
                >
                  {charts.orderStatus
                    .filter((s) => s.count > 0)
                    .map((entry) => (
                      <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "#6366f1"} />
                    ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            {charts.orderStatus.map((s) => (
              <div key={s.status} className="flex items-center justify-between rounded-xl bg-slate-100/70 px-2.5 py-1.5 dark:bg-slate-800/60">
                <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.status] }} />
                  {s.status}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">{s.count}</span>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <Panel className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {featuredOrder
                  ? `Order material planner · ${featuredOrder.orderNumber}`
                  : "Order material planner"}
              </h2>
              <p className="text-xs text-slate-500">
                {featuredOrder
                  ? `${featuredOrder.yantra?.name} × ${featuredOrder.quantity} (${featuredOrder.customer})`
                  : "No open unissued orders right now."}
              </p>
            </div>
            <Link to="/orders" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              All orders →
            </Link>
          </div>

          {featuredOrder?.requirements?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Material</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Required</th>
                    <th className="py-2.5 px-3 text-right font-semibold">In stock</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                  {featuredOrder.requirements.map((req) => (
                    <tr key={req.materialId}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-slate-100">
                        {req.name} <span className="text-xs font-normal text-slate-500">({req.code})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium">
                        {req.required} {req.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium">
                        {req.available} {req.unit}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        {req.plannedShortage > 0 ? (
                          <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                            Short {req.plannedShortage} {req.unit}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            Ready
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <LottieBadge type="empty" className="h-16 w-16" />
              <p className="mt-2 text-sm text-slate-500">Create a production order to preview material requirements.</p>
            </div>
          )}
        </Panel>

        <Panel className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Needs attention</h2>
            <Link to="/alerts" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              View all →
            </Link>
          </div>
          {alerts.length ? (
            <ul className="space-y-2.5">
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white/60 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{alert.name}</p>
                    <p className="text-xs text-slate-500">
                      Stock: {alert.stock} {alert.unit} · Order {alert.suggestedReorder} {alert.unit}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      alert.severity === "Critical"
                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {alert.severity}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center py-8 text-center">
              <LottieBadge type="success" className="h-14 w-14" />
              <p className="mt-2 text-xs font-medium text-slate-500">All materials are above reorder levels.</p>
            </div>
          )}
        </Panel>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Panel className="p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">14-day inbound vs outbound activity</h2>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.movementTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Area type="monotone" dataKey="inbound" name="Inbound" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                <Area type="monotone" dataKey="outbound" name="Outbound" stroke="#f43f5e" fill="#f43f5e" fillOpacity={0.18} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Latest production orders</h2>
            <Link to="/orders" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Manage →
            </Link>
          </div>
          <div className="space-y-2.5">
            {latestOrders.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white/60 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {order.orderNumber} · {order.yantra?.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {order.quantity} units · {order.customer}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {order.status}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <Panel className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Customer order status</h2>
              <p className="text-xs text-slate-500">Pending, partial, delivered &amp; cancelled orders.</p>
            </div>
            <Link to="/customer-orders" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Open →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {(charts.customerOrderStatus || []).map((s) => (
              <Link
                key={s.status}
                to="/customer-orders"
                className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white/60 px-3 py-2.5 text-xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <span className="flex items-center gap-2 font-semibold capitalize text-slate-700 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CUST_STATUS_COLORS[s.status] || "#6366f1" }} />
                  {s.status}
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">{s.count}</span>
              </Link>
            ))}
          </div>
        </Panel>

        <Panel className="p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Latest customer orders</h2>
              <p className="text-xs text-slate-500">Click any customer to open their profile or manage deliveries.</p>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/customers" className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400">
                Customers →
              </Link>
              <Link to="/customer-orders" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                All orders →
              </Link>
            </div>
          </div>
          {latestCustomerOrders.length ? (
            <div className="space-y-2.5">
              {latestCustomerOrders.map((co) => (
                <div
                  key={co.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/60 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link to="/customer-orders" className="font-mono text-xs font-extrabold text-indigo-600 hover:underline dark:text-indigo-400">
                        {co.orderNo}
                      </Link>
                      {co.customer ? (
                        <Link to={`/customers/${co.customer.id}`} className="truncate text-sm font-bold text-slate-900 hover:text-indigo-600 dark:text-white">
                          {co.customer.name}
                        </Link>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500">
                      {co.itemCount} item(s) · Total: {formatInr(co.totalAmount)} · Delivered: {formatInr(co.deliveredAmount)}
                    </p>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-bold capitalize"
                    style={{
                      backgroundColor: `${CUST_STATUS_COLORS[co.status] || "#6366f1"}20`,
                      color: CUST_STATUS_COLORS[co.status] || "#6366f1",
                    }}
                  >
                    {co.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-400">No customer orders yet.</p>
          )}
        </Panel>
      </section>
    </div>
  );
}
