import { useQuery } from "@tanstack/react-query";
import { PageHeader, Panel } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";

export default function ReceiptsHistory() {
  const { data, isLoading } = useQuery({
    queryKey: ["receipts"],
    queryFn: () => api.receipts.list({ limit: 100 }),
  });

  if (isLoading) return <PageSkeleton />;
  const receipts = data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader eyebrow="Inbound Ledger" title="Goods Receipts (GRN)" description="All barcode-received stock batches." />

      <Panel className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">GRN #</th>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Supplier</th>
              <th className="px-4 py-3 font-semibold">Challan / Inv</th>
              <th className="px-4 py-3 text-right font-semibold">Lines</th>
              <th className="px-4 py-3 font-semibold">Received by</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {receipts.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">{r.grnNumber}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(r.createdAt).toLocaleString("en-IN")}</td>
                <td className="px-4 py-3">{r.supplier || "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{r.invoiceNo || "—"}</td>
                <td className="px-4 py-3 text-right font-bold">{r.lines?.length ?? 0}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{r.receivedBy?.name}</td>
              </tr>
            ))}
            {receipts.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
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
