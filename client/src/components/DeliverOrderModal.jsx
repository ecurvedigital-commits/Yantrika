import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Truck } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { PrimaryButton, SecondaryButton } from "./PageHeader.jsx";
import { api, createIdempotencyKey } from "../services/api.js";
import { cleanUnit } from "../utils/sound.js";

export function DeliverOrderModal({ order, onClose, onDelivered }) {
  const queryClient = useQueryClient();
  const pendingItems = (order.items || []).filter((it) => (it.pendingQty ?? it.orderedQty - it.deliveredQty) > 0);
  const [quantities, setQuantities] = useState(() =>
    Object.fromEntries(
      pendingItems.map((it) => [
        it.id,
        String(it.availableQty ?? it.pendingQty ?? it.orderedQty - it.deliveredQty),
      ]),
    ),
  );
  const [note, setNote] = useState("");
  const [idemKey] = useState(() => createIdempotencyKey("deliv"));

  const deliverMutation = useMutation({
    mutationFn: (payload) => api.customerOrders.deliver(order.id, payload),
    onSuccess: (res) => {
      toast.success(`Delivery recorded · ${res.order.orderNo} is now ${res.order.status}`);
      queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
      queryClient.invalidateQueries({ queryKey: ["customer-detail"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["customer-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      queryClient.invalidateQueries({ queryKey: ["yantras"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["movements"] });
      onDelivered?.(res.order);
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <Modal
      title={`Deliver · ${order.orderNo}`}
      description={`Customer: ${order.customer?.name || "—"}. Enter quantities to deliver now (stock is deducted atomically).`}
      onClose={onClose}
      size="max-w-2xl"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const deliveries = [];
          for (const it of pendingItems) {
            const qty = Number(quantities[it.id]);
            const pend = it.pendingQty ?? it.orderedQty - it.deliveredQty;
            if (!qty || qty <= 0) continue;
            if (qty > pend) {
              toast.error(`Cannot deliver ${qty} for ${it.name} — only ${pend} pending.`);
              return;
            }
            if (it.availableQty !== undefined && qty > it.availableQty) {
              toast.error(`Only ${it.availableQty} ${cleanUnit(it.unit)} of ${it.name} in stock.`);
              return;
            }
            deliveries.push({ itemId: it.id, qty, note: note.trim() });
          }
          if (deliveries.length === 0) {
            toast.error("Enter a delivery quantity greater than 0 for at least one item.");
            return;
          }
          deliverMutation.mutate({ deliveries, idempotencyKey: idemKey });
        }}
      >
        <div className="divide-y divide-slate-200/70 rounded-2xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
          {pendingItems.map((it) => {
            const pend = it.pendingQty ?? it.orderedQty - it.deliveredQty;
            const unit = cleanUnit(it.unit);
            return (
              <div key={it.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-slate-900 dark:text-white">{it.name}</p>
                    {it.availableQty > 0 ? (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {it.availableQty} {unit} ready from stock
                      </span>
                    ) : (
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                        Out of stock
                      </span>
                    )}
                    {it.prodStatus === "Dispatched" ? (
                      <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                        Dispatched
                      </span>
                    ) : it.prodStatus === "In Production" ? (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        {it.inProductionQty} {unit} in production
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-500">
                    Ordered: {it.orderedQty} {unit} · Delivered: {it.deliveredQty} {unit} ·{" "}
                    <span className="font-bold text-amber-600 dark:text-amber-400">Pending: {pend} {unit}</span>
                  </p>
                </div>
                <label className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Deliver ({unit}):</span>
                  <input
                    type="number"
                    min="0"
                    max={it.availableQty ?? pend}
                    step="any"
                    className="form-field w-28 text-right font-bold"
                    value={quantities[it.id] ?? ""}
                    onChange={(e) => setQuantities((prev) => ({ ...prev, [it.id]: e.target.value }))}
                  />
                </label>
              </div>
            );
          })}
        </div>

        <label className="block">
          <span className="form-label">Delivery Note (optional)</span>
          <input
            className="form-field"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Dispatch challan / vehicle / hand-over note"
          />
        </label>

        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={deliverMutation.isPending}>
            <Truck className="h-4 w-4" />
            {deliverMutation.isPending ? "Recording..." : "Confirm Delivery"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
