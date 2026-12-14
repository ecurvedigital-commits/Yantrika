import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Download } from "lucide-react";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { PageHeader, Panel, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";

export default function Movements() {
  const { isStaff } = useAuth();
  const [type, setType] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [dealerId, setDealerId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const filters = {
    type: type || undefined,
    materialId: materialId || undefined,
    dealerId: dealerId || undefined,
    from: from || undefined,
    to: to || undefined,
    limit: 50,
  };

  const movementsQuery = useQuery({
    queryKey: ["movements", filters],
    queryFn: () => api.movements.list(filters),
  });
  const materialsQuery = useQuery({
    queryKey: ["materials", "filter"],
    queryFn: () => api.materials.list({ limit: 100 }),
  });
  const dealersQuery = useQuery({
    queryKey: ["dealers"],
    queryFn: api.users.dealers,
  });

  if (movementsQuery.isLoading) return <PageSkeleton />;

  const items = movementsQuery.data?.items || [];
  const materials = materialsQuery.data?.items || [];
  const dealers = dealersQuery.data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Append-only ledger"
        title="Stock movements"
        description="Every inbound, outbound, production consumption, and stock adjustment is recorded immutably."
        action={
          isStaff ? (
            <a href={api.movements.exportUrl(filters)}>
              <SecondaryButton>
                <Download className="h-4 w-4" />
                Export CSV
              </SecondaryButton>
            </a>
          ) : null
        }
      />

      <Panel className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <select className="form-field" value={type} onChange={(e) => setType(e.target.value)} aria-label="Movement type">
          <option value="">All types</option>
          <option value="INBOUND">INBOUND</option>
          <option value="OUTBOUND">OUTBOUND</option>
          <option value="PRODUCTION_USE">PRODUCTION_USE</option>
          <option value="ADJUSTMENT">ADJUSTMENT</option>
        </select>

        <select
          className="form-field"
          value={materialId}
          onChange={(e) => setMaterialId(e.target.value)}
          aria-label="Filter by material"
        >
          <option value="">All materials</option>
          {materials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.code})
            </option>
          ))}
        </select>

        <select
          className="form-field"
          value={dealerId}
          onChange={(e) => setDealerId(e.target.value)}
          aria-label="Filter by dealer"
        >
          <option value="">All dealers</option>
          {dealers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.userId})
            </option>
          ))}
        </select>

        <input type="date" className="form-field" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input type="date" className="form-field" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </Panel>

      <Panel className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">Material</th>
              <th className="px-4 py-3 text-right font-semibold">Change</th>
              <th className="px-4 py-3 text-right font-semibold">Balance</th>
              <th className="px-4 py-3 font-semibold">Actor &amp; Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {items.map((row) => {
              const positive = row.quantity >= 0;
              return (
                <tr key={row.id}>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(row.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <BubbleIcon
                        icon={positive ? ArrowDownLeft : ArrowUpRight}
                        tone={positive ? "emerald" : "rose"}
                        size="sm"
                      />
                      <span className="text-xs font-bold">{row.type}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    {row.material?.name}{" "}
                    <span className="text-xs font-normal text-slate-500">({row.material?.code})</span>
                  </td>
                  <td className={`px-4 py-3 text-right font-extrabold ${positive ? "text-emerald-600" : "text-rose-600"}`}>
                    {positive ? `+${row.quantity}` : row.quantity} {row.material?.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-bold">
                    {row.balanceAfter} {row.material?.unit}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {row.performedBy?.name} ({row.performedBy?.userId})
                    </span>
                    {row.order ? ` · ${row.order.orderNumber}` : ""}
                    {row.note ? ` · ${row.note}` : ""}
                  </td>
                </tr>
              );
            })}
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                  No stock movements match the selected filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
