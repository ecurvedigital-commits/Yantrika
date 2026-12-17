import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { IndianRupee, Repeat, ShoppingBag, Users, Wallet } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { PageHeader, Panel } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

export default function CustomerAnalytics() {
  const navigate = useNavigate();
  const [range, setRange] = useState("all");
  const [limit, setLimit] = useState("10");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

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

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const { kpis, topCustomers } = data;
  const kpiCards = [
    { label: "Total Customers", value: kpis.totalCustomers, icon: Users, tone: "indigo" },
    { label: "Active Customers", value: kpis.activeCustomers, icon: ShoppingBag, tone: "sky" },
    { label: "Repeat Customers", value: kpis.repeatCustomers, icon: Repeat, tone: "emerald" },
    { label: "Avg Order Value", value: formatInr(kpis.averageOrderValue), icon: IndianRupee, tone: "amber" },
    { label: "Total Pending Value", value: formatInr(kpis.totalPendingValue), icon: Wallet, tone: "rose" },
  ];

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
          <Panel key={c.label} className="p-4">
            <div className="flex items-center justify-between">
              <BubbleIcon icon={c.icon} tone={c.tone} size="sm" />
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{c.label}</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{c.value}</p>
          </Panel>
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
        <div className="border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Customer Ranking</h2>
        </div>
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
              {topCustomers.map((c, idx) => (
                <tr
                  key={c.id}
                  onClick={() => navigate(`/customers/${c.id}`)}
                  className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-900/50"
                >
                  <td className="px-4 py-3 font-bold text-slate-400">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <Link to={`/customers/${c.id}`} className="font-bold text-indigo-600 hover:underline dark:text-indigo-400">
                      {c.name}
                    </Link>
                    {c.phone ? <p className="text-xs text-slate-500">{c.phone}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold">{c.ordersCount}</td>
                  <td className="px-4 py-3 text-right font-bold">{formatInr(c.totalValue)}</td>
                  <td className="px-4 py-3 text-right text-emerald-600 font-semibold">{formatInr(c.deliveredValue)}</td>
                  <td className="px-4 py-3 text-right text-amber-600 font-semibold">{formatInr(c.pendingValue)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {c.lastOrderDate ? new Date(c.lastOrderDate).toLocaleDateString("en-IN") : "—"}
                  </td>
                </tr>
              ))}
              {topCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                    No customer order data in this period.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
