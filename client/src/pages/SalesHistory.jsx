import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { RotateCcw } from "lucide-react";
import { PageHeader, Panel, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

export default function SalesHistory() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();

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
      <PageHeader eyebrow="Billing Ledger" title="Sales History" description="All POS invoices with GST totals and manager void/return support." />

      <Panel className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">Invoice</th>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 text-right font-semibold">Items</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              {isStaff ? <th className="px-4 py-3 text-right font-semibold">Action</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {sales.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">{s.invoiceNumber}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(s.createdAt).toLocaleString("en-IN")}</td>
                <td className="px-4 py-3">{s.customerName}</td>
                <td className="px-4 py-3 text-right">{s.lines?.length ?? 0}</td>
                <td className="px-4 py-3 text-right font-extrabold">{formatInr(s.grandTotal)}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      s.status === "COMPLETED" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-600"
                    }`}
                  >
                    {s.status}
                  </span>
                </td>
                {isStaff ? (
                  <td className="px-4 py-3 text-right">
                    {s.status === "COMPLETED" ? (
                      <SecondaryButton
                        className="min-h-[32px] px-3 py-1 text-xs"
                        disabled={voidMutation.isPending}
                        onClick={() => voidMutation.mutate({ id: s.id, reason: "Customer return" })}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Return / Void
                      </SecondaryButton>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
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
