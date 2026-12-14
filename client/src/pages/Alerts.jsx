import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AlertTriangle, CheckCircle2, PackagePlus } from "lucide-react";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { LottieBadge } from "../components/LottieBadge.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api, createIdempotencyKey } from "../services/api.js";

export default function Alerts() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [restockTarget, setRestockTarget] = useState(null);
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["alerts"],
    queryFn: api.alerts.list,
  });

  const restockMutation = useMutation({
    mutationFn: (payload) => api.movements.create(payload),
    onSuccess: (res) => {
      toast.success(`Restocked ${res.material.name} to ${res.material.stock} ${res.material.unit}`);
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setRestockTarget(null);
      setQty("");
      setNote("");
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const alerts = data.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Replenishment"
        title="Material alerts"
        description="Stock is compared against active order demand and each material's reorder level."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel className="flex items-center gap-4 p-5">
          <BubbleIcon icon={AlertTriangle} tone="rose" size="lg" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Critical shortages</p>
            <p className="text-3xl font-extrabold text-slate-900 dark:text-white">{data.criticalCount}</p>
          </div>
          {data.criticalCount > 0 ? <LottieBadge type="warningPulse" className="ml-auto h-12 w-12" /> : null}
        </Panel>
        <Panel className="flex items-center gap-4 p-5">
          <BubbleIcon icon={PackagePlus} tone="amber" size="lg" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Reorder warnings</p>
            <p className="text-3xl font-extrabold text-slate-900 dark:text-white">{data.lowCount}</p>
          </div>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="border-b border-slate-200/70 px-5 py-4 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Replenishment recommendations</h2>
        </div>

        {alerts.length ? (
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {alerts.map((alert) => (
              <article
                key={alert.id}
                className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(5.5rem,0.7fr))_auto] sm:items-center sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">{alert.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        alert.severity === "Critical"
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {alert.severity}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {alert.code} · {alert.warehouse}
                  </p>
                </div>

                <div>
                  <span className="block text-[11px] text-slate-500">In stock</span>
                  <span className="text-sm font-bold">
                    {alert.stock} {alert.unit}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Open demand</span>
                  <span className="text-sm font-bold">
                    {alert.demand} {alert.unit}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Reorder level</span>
                  <span className="text-sm font-bold">
                    {alert.minimumStock} {alert.unit}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Suggested order</span>
                  <span className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                    +{alert.suggestedReorder} {alert.unit}
                  </span>
                </div>

                {isStaff ? (
                  <PrimaryButton
                    onClick={() => {
                      setRestockTarget(alert);
                      setQty(String(alert.suggestedReorder || 10));
                      setNote("Replenishment from alert");
                    }}
                  >
                    Receive
                  </PrimaryButton>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <LottieBadge type="success" className="h-16 w-16" fallback={<CheckCircle2 className="h-12 w-12 text-emerald-500" />} />
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">No shortages or low stock</h3>
            <p className="mt-1 text-sm text-slate-500">Current material stock covers all open production orders.</p>
          </div>
        )}
      </Panel>

      {restockTarget ? (
        <Modal
          title={`Receive ${restockTarget.name}`}
          description={`Current stock: ${restockTarget.stock} ${restockTarget.unit}`}
          onClose={() => setRestockTarget(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              restockMutation.mutate({
                materialId: restockTarget.id,
                type: "INBOUND",
                quantity: Number(qty),
                note: note.trim(),
                idempotencyKey: createIdempotencyKey("alert"),
              });
            }}
          >
            <div>
              <label className="form-label" htmlFor="restock-qty">
                Quantity received ({restockTarget.unit})
              </label>
              <input
                id="restock-qty"
                type="number"
                step="any"
                min="0.0001"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="form-field"
                required
              />
            </div>
            <div>
              <label className="form-label" htmlFor="restock-note">
                Note
              </label>
              <input
                id="restock-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="form-field"
              />
            </div>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setRestockTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={restockMutation.isPending}>
                {restockMutation.isPending ? "Saving..." : "Confirm Inbound"}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
