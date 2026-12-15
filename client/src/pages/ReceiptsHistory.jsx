import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react";
import { PageHeader, Panel } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

export default function ReceiptsHistory() {
  const [expandedId, setExpandedId] = useState(null);
  const { data, isLoading } = useQuery({
    queryKey: ["receipts"],
    queryFn: () => api.receipts.list({ limit: 100 }),
  });

  if (isLoading) return <PageSkeleton />;
  const receipts = data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Inbound Ledger"
        title="Goods Receipts (GRN)"
        description="Purchase & Stock-IN records of all materials and products received into the workshop, with quantities and cost pricing."
      />

      <Panel className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">GRN #</th>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Items Received</th>
              <th className="px-4 py-3 font-semibold">Supplier &amp; Challan</th>
              <th className="px-4 py-3 text-right font-semibold">Total Value</th>
              <th className="px-4 py-3 font-semibold">Received by</th>
              <th className="px-4 py-3 text-right font-semibold">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {receipts.map((r) => {
              const totalValue = (r.lines || []).reduce(
                (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.costPrice) || 0),
                0,
              );
              const isOpen = expandedId === r.id;
              return (
                <Fragment key={r.id}>
                  <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {r.grnNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(r.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(r.lines || []).map((l, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {l.name} × {l.qty} {l.unit}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">{r.supplier || "Direct / Internal"}</span>
                      {r.invoiceNo ? ` · ${r.invoiceNo}` : ""}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-slate-900 dark:text-white">
                      {formatInr(totalValue)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{r.receivedBy?.name || "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : r.id)}
                        aria-label={`Toggle details for ${r.grnNumber}`}
                        className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                      >
                        {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                      <td colSpan={7} className="px-6 py-4">
                        <div className="space-y-2">
                          {(r.lines || []).map((l, idx) => (
                            <div
                              key={idx}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                            >
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white">{l.name}</span>
                                <span className="ml-2 font-mono text-slate-500">{l.barcode}</span>
                                {l.batchNo ? <span className="ml-2 text-indigo-600">Batch: {l.batchNo}</span> : null}
                              </div>
                              <div className="flex items-center gap-4">
                                <span>
                                  Qty: <strong>{l.qty} {l.unit}</strong>
                                </span>
                                <span>
                                  Unit Cost: <strong>{formatInr(l.costPrice)}</strong>
                                </span>
                                <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                                  {formatInr((Number(l.qty) || 0) * (Number(l.costPrice) || 0))}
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
            {receipts.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                  No goods receipts yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
