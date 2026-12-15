import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { PageHeader, Panel, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

export default function SalesHistory() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [expandedId, setExpandedId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["sales"],
    queryFn: () => api.sales.list({ limit: 100 }),
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }) => api.sales.void(id, reason),
    onSuccess: (res) => {
      toast.success(`Voided ${res.sale.invoiceNumber} and restored stock`);
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      queryClient.invalidateQueries({ queryKey: ["yantras"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) return <PageSkeleton />;
  const sales = data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Billing Ledger"
        title="Sales History"
        description="All POS invoices with sold products, GST breakdown, and manager void/return support."
      />

      <Panel className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">Invoice</th>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Products Sold</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {sales.map((s) => {
              const isOpen = expandedId === s.id;
              return (
                <Fragment key={s.id}>
                  <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {s.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(s.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3">{s.customerName}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(s.lines || []).map((l, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {l.name} × {l.qty}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold">{formatInr(s.grandTotal)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          s.status === "COMPLETED"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-600"
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {isStaff && s.status === "COMPLETED" ? (
                          <SecondaryButton
                            className="min-h-[32px] px-3 py-1 text-xs"
                            disabled={voidMutation.isPending}
                            onClick={() => voidMutation.mutate({ id: s.id, reason: "Customer return" })}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Return / Void
                          </SecondaryButton>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : s.id)}
                          aria-label={`Toggle details for ${s.invoiceNumber}`}
                          className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                        >
                          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                      <td colSpan={7} className="px-6 py-4">
                        <div className="space-y-2">
                          {(s.lines || []).map((l, idx) => (
                            <div
                              key={idx}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                            >
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white">{l.name}</span>
                                <span className="ml-2 font-mono text-slate-500">{l.barcode}</span>
                              </div>
                              <div className="flex items-center gap-4">
                                <span>
                                  Qty: <strong>{l.qty} {l.unit}</strong>
                                </span>
                                <span>
                                  Price: <strong>{formatInr(l.unitPrice)}</strong> (+{l.taxPercent}% GST)
                                </span>
                                <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                                  {formatInr(l.lineTotal)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
            {sales.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                  No sales recorded yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
