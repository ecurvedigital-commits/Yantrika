import { useState } from "react";
import toast from "react-hot-toast";
import { Factory } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { PrimaryButton, SecondaryButton } from "./PageHeader.jsx";
import { producibleQty } from "../utils/production.js";

/** Lets staff pick how many units of each line to send to production; suggests what stock cannot cover. */
export function ProduceOrderModal({ order, isPending, onSubmit, onClose }) {
  const lines = order.items.filter((it) => it.yantra && it.pendingQty > 0);
  const [quantities, setQuantities] = useState(() =>
    Object.fromEntries(lines.map((it) => [it.id, String(Math.ceil(it.shortageQty || 0))])),
  );

  return (
    <Modal
      title={`Produce · ${order.orderNo}`}
      description="Choose how many units of each item to send to production. The missing quantity is filled in for you."
      onClose={onClose}
      size="max-w-2xl"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const items = lines
            .map((it) => ({ itemId: it.id, qty: Number(quantities[it.id]) || 0 }))
            .filter((it) => it.qty > 0);
          if (items.length === 0) {
            toast.error("Enter a quantity to produce for at least one item.");
            return;
          }
          onSubmit(items);
        }}
      >
        <div className="divide-y divide-slate-200/70 rounded-2xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
          {lines.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{it.name}</p>
                <p className="text-xs text-slate-500">
                  <span className="font-bold text-amber-600 dark:text-amber-400">Pending: {it.pendingQty}</span>
                  {" · "}
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">Available: {it.availableQty}</span>
                  {" · "}In production: {it.inProductionQty}
                </p>
              </div>
              {producibleQty(it) > 0 ? (
                <label className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Produce (max {producibleQty(it)}):</span>
                  <input
                    type="number"
                    min="0"
                    max={producibleQty(it)}
                    step="1"
                    className="form-field w-28 text-right font-bold"
                    value={quantities[it.id]}
                    onChange={(e) => setQuantities((prev) => ({ ...prev, [it.id]: e.target.value }))}
                  />
                </label>
              ) : (
                <span className="text-xs font-semibold text-slate-500">Already in production</span>
              )}
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={isPending}>
            <Factory className="h-4 w-4" />
            {isPending ? "Sending..." : "Send to production"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
