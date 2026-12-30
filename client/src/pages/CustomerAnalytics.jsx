import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, IndianRupee, Repeat, ShoppingBag, Users, Wallet } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { cleanUnit, formatInr } from "../utils/sound.js";

const BADGE_STYLE = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  partial: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
};

function RankingTable({ customers, emptyText = "No customer order data in this period." }) {
  const navigate = useNavigate();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
          <tr>
            <th className="px-4 py-3 font-semibold">#</th>
            <th className="px-4 py-3 font-semibold">Customer</th>
            <th className="px-4 py-3 text-right font-semibold">Orders</th>
            <th className="px-4 py-3 text-right font-semibold">Total Value</th>
            <th className="px-4 py-3 text-right font-semibold">Delivered Value</th>
            <th className="px-4 py-3 text-right font-semibold">Pending Value</th>
            <th className="px-4 py-3 font-semibold">Last Order</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {customers.map((c, idx) => (
            <tr
              key={c.id}
              onClick={() => navigate(`/customers/${c.id}`)}
              className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-900/50"
            >
              <td className="px-4 py-3 font-bold text-slate-400">{c.rank ?? idx + 1}</td>
              <td className="px-4 py-3">
                <Link to={`/customers/${c.id}`} className="font-bold text-indigo-600 hover:underline dark:text-indigo-400">
                  {c.name}
                </Link>
                {c.phone ? <p className="text-xs text-slate-500">{c.phone}</p> : null}
              </td>
              <td className="px-4 py-3 text-right font-extrabold">{c.ordersCount}</td>
              <td className="px-4 py-3 text-right font-bold">{formatInr(c.totalValue)}</td>
              <td className="px-4 py-3 text-right font-semibold text-emerald-600">{formatInr(c.deliveredValue)}</td>
              <td className="px-4 py-3 text-right font-semibold text-amber-600">{formatInr(c.pendingValue)}</td>
              <td className="px-4 py-3 text-xs text-slate-500">
                {c.lastOrderDate ? new Date(c.lastOrderDate).toLocaleDateString("en-IN") : "—"}
              </td>
            </tr>
          ))}
          {customers.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                {emptyText}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** Every customer in rank order for the period chosen on the page. */
function AllRankingsModal({ params, onClose }) {
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["customer-analytics", "all-rankings", params],
    queryFn: () => api.analytics.customers({ ...params, limit: "all" }),
  });
  const ranked = (data?.topCustomers || []).map((c, idx) => ({ ...c, rank: idx + 1 }));
  const term = search.trim().toLowerCase();
  const shown = term ? ranked.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(term)) : ranked;

  return (
    <Modal
      title={`All Customer Rankings${data ? ` (${ranked.length})` : ""}`}
      description="Ranked by number of orders, then total value. Customers without orders are at the end."
      onClose={onClose}
      size="max-w-5xl"
    >
      <input
        type="search"
        className="form-field mb-3"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search customer name or phone..."
        aria-label="Search customer rankings"
      />
      {isLoading ? <p className="py-10 text-center text-sm text-slate-400">Loading rankings...</p> : null}
      {error ? <div className="form-error">{error.message}</div> : null}
      {data ? (
        <div className="max-h-[60vh] overflow-y-auto">
          <RankingTable customers={shown} emptyText="No customers found." />
        </div>
      ) : null}
    </Modal>
  );
}

export default function CustomerAnalytics() {
  const [showAllRankings, setShowAllRankings] = useState(false);
  const [range, setRange] = useState("all");
  const [limit, setLimit] = useState("10");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [kpiModal, setKpiModal] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["customer-analytics", range, limit, from, to],
    queryFn: () =>
      api.analytics.customers({
        range,
        limit,
        from: range === "custom" ? from : undefined,
        to: range === "custom" ? to : undefined,
      }),
  });

  const ordersQuery = useQuery({
    queryKey: ["customer-orders", "analytics-list"],
    queryFn: () => api.customerOrders.list({ limit: 50 }),
    retry: false,
  });

  const customersQuery = useQuery({
    queryKey: ["customers", "analytics-popup"],
    queryFn: () => api.customers.list({ limit: 100 }),
    enabled: Boolean(kpiModal),
  });

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const { kpis, topCustomers } = data;
  const allOrders = ordersQuery.data?.items || [];
  const allCustomers = customersQuery.data?.items || [];

  const kpiCards = [
    { key: "total", label: "Total Customers", value: kpis.totalCustomers, icon: Users, tone: "indigo" },
    { key: "active", label: "Active Customers", value: kpis.activeCustomers, icon: ShoppingBag, tone: "sky" },
    { key: "repeat", label: "Repeat Customers", value: kpis.repeatCustomers, icon: Repeat, tone: "emerald" },
    { key: "avg", label: "Avg Order Value", value: formatInr(kpis.averageOrderValue), icon: IndianRupee, tone: "amber" },
    { key: "pending", label: "Total Pending Value", value: formatInr(kpis.totalPendingValue), icon: Wallet, tone: "rose" },
  ];

  const renderModalContent = () => {
    if (kpiModal === "total") {
      return (
        <div className="max-h-[55vh] divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800">
          {allCustomers.map((c) => (
            <Link
              key={c.id}
              to={`/customers/${c.id}`}
              className="flex items-center justify-between py-2.5 text-sm hover:text-indigo-600"
            >
              <div>
                <p className="font-bold">{c.name}</p>
                <p className="text-xs text-slate-500">{c.phone || c.email || "No contact"}</p>
              </div>
              <span className="text-xs font-bold text-slate-500">{c.totalOrders ?? 0} orders</span>
            </Link>
          ))}
          {allCustomers.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No customers found.</p> : null}
        </div>
      );
    }

    if (kpiModal === "active" || kpiModal === "repeat") {
      const minOrders = kpiModal === "repeat" ? 2 : 1;
      const filtered = allCustomers.filter((c) => (c.totalOrders ?? 0) >= minOrders);
      return (
        <div className="max-h-[55vh] divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800">
          {filtered.map((c) => (
            <Link
              key={c.id}
              to={`/customers/${c.id}`}
              className="flex items-center justify-between py-2.5 text-sm hover:text-indigo-600"
            >
              <div>
                <p className="font-bold">{c.name}</p>
                <p className="text-xs text-slate-500">{c.phone || "—"}</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-extrabold text-indigo-600">{c.totalOrders} orders</p>
                <p className="text-slate-500">{formatInr(c.totalValue)}</p>
              </div>
            </Link>
          ))}
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No customers in this category.</p>
          ) : null}
        </div>
      );
    }

    if (kpiModal === "avg") {
      const nonCancelled = allOrders.filter((o) => o.status !== "cancelled");
      return (
        <div className="max-h-[55vh] divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800">
          {nonCancelled.map((o) => (
            <div key={o.id} className="flex items-center justify-between py-2.5 text-sm">
              <div>
                <p className="font-mono text-xs font-bold text-indigo-600">{o.orderNo}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{o.customer?.name || "—"}</p>
              </div>
              <span className="font-extrabold">{formatInr(o.totalAmount)}</span>
            </div>
          ))}
          {nonCancelled.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No orders yet.</p> : null}
        </div>
      );
    }

    if (kpiModal === "pending") {
      const pendingOrders = allOrders.filter((o) => o.status === "pending" || o.status === "partial");
      return (
        <div className="max-h-[55vh] divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800">
          {pendingOrders.map((o) => {
            const pendVal = Math.max(0, (o.totalAmount || 0) - (o.deliveredAmount || 0));
            return (
              <Link
                key={o.id}
                to="/customer-orders"
                className="flex items-center justify-between py-2.5 text-sm hover:text-indigo-600"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-indigo-600">{o.orderNo}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{o.customer?.name || "—"}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-extrabold text-rose-600">{formatInr(pendVal)} pending</p>
                  <p className="text-slate-400">of {formatInr(o.totalAmount)}</p>
                </div>
              </Link>
            );
          })}
          {pendingOrders.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No pending value!</p> : null}
        </div>
      );
    }

    return null;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Customer Insights"
        title="Customer Analytics"
        description="Top customers ranked by order frequency and total revenue (cancelled orders excluded)."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select className="form-field w-auto text-xs" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range">
              <option value="all">All time</option>
              <option value="this_month">This month</option>
              <option value="last_30_days">Last 30 days</option>
              <option value="this_year">This year</option>
              <option value="custom">Custom range</option>
            </select>
            {range === "custom" ? (
              <>
                <input type="date" className="form-field w-auto text-xs" value={from} onChange={(e) => setFrom(e.target.value)} />
                <input type="date" className="form-field w-auto text-xs" value={to} onChange={(e) => setTo(e.target.value)} />
              </>
            ) : null}
            <select className="form-field w-auto text-xs" value={limit} onChange={(e) => setLimit(e.target.value)} aria-label="Top limit">
              <option value="5">Top 5</option>
              <option value="10">Top 10</option>
              <option value="20">Top 20</option>
            </select>
          </div>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpiCards.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setKpiModal(c.key)}
            className="group block text-left"
          >
            <Panel className="p-4 transition hover:-translate-y-0.5">
              <div className="flex items-center justify-between">
                <BubbleIcon icon={c.icon} tone={c.tone} size="sm" />
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-500" />
              </div>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{c.label}</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{c.value}</p>
            </Panel>
          </button>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Panel className="p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">Top Customers by Orders</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topCustomers} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Bar dataKey="ordersCount" name="Orders" fill="#6366f1" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">Top Customers by Revenue (INR)</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topCustomers} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip formatter={(val) => formatInr(val)} />
                <Bar dataKey="totalValue" name="Total Value" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="pendingValue" name="Pending Value" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </section>

      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Customer Ranking</h2>
          <button
            type="button"
            onClick={() => setShowAllRankings(true)}
            className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            See all →
          </button>
        </div>
        <RankingTable customers={topCustomers} />
      </Panel>

      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">All Customer Orders ({allOrders.length})</h2>
          <Link to="/customer-orders" className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400">
            Manage orders →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Order #</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Items</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
                <th className="px-4 py-3 text-right font-semibold">Delivered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {allOrders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                  <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {ord.orderNo}
                    <p className="font-sans text-[11px] font-normal text-slate-400">
                      {new Date(ord.createdAt).toLocaleDateString("en-IN")}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {ord.customer ? (
                      <Link to={`/customers/${ord.customer.id}`} className="font-bold text-slate-900 hover:text-indigo-600 dark:text-white">
                        {ord.customer.name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {(ord.items || []).map((it) => (
                      <div key={it.id}>
                        <span className="font-semibold">{it.name}:</span> {it.deliveredQty}/{it.orderedQty} {cleanUnit(it.unit)}
                        {it.pendingQty > 0 ? <span className="ml-1 font-bold text-amber-600">({it.pendingQty} pending)</span> : null}
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${BADGE_STYLE[ord.status] || ""}`}>
                      {ord.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold">{formatInr(ord.totalAmount)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-600">{formatInr(ord.deliveredAmount)}</td>
                </tr>
              ))}
              {allOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">
                    No customer orders recorded yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>

      {showAllRankings ? (
        <AllRankingsModal
          params={{ range, from: range === "custom" ? from : undefined, to: range === "custom" ? to : undefined }}
          onClose={() => setShowAllRankings(false)}
        />
      ) : null}

      {kpiModal ? (
        <Modal
          title={kpiCards.find((c) => c.key === kpiModal)?.label || "Details"}
          onClose={() => setKpiModal(null)}
          size="max-w-md"
        >
          {renderModalContent()}
        </Modal>
      ) : null}
    </div>
  );
}
