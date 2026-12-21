import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Plus, Trash2 } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { PrimaryButton, SecondaryButton } from "./PageHeader.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

export function CustomerOrderModal({ fixedCustomerId, fixedCustomerName, onClose, onCreated }) {
  const queryClient = useQueryClient();
  const [customerId, setCustomerId] = useState(fixedCustomerId || "");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState([{ itemId: "", orderedQty: "1", rate: "" }]);

  const customersQuery = useQuery({
    queryKey: ["customers", "dropdown"],
    queryFn: () => api.customers.list({ limit: 100 }),
    enabled: !fixedCustomerId,
  });

  const yantrasQuery = useQuery({
    queryKey: ["yantras", "dropdown"],
    queryFn: () => api.yantras.list({ limit: 100 }),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => api.customerOrders.create(payload),
    onSuccess: (res) => {
      toast.success(`Created order ${res.order.orderNo}`);
      queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["customer-detail"] });
      queryClient.invalidateQueries({ queryKey: ["customer-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["yantras"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onCreated?.(res.order);
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const yantras = yantrasQuery.data?.items || [];

  const updateLine = (idx, patch) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next = { ...line, ...patch };
        if (patch.itemId !== undefined) {
          const found = yantras.find((x) => x.id === next.itemId);
          if (found && patch.rate === undefined) {
            next.rate = String(found.sellingPrice || found.costPrice || 0);
          }
        }
        return next;
      }),
    );
  };

  const totalAmount = lines.reduce((sum, l) => sum + (Number(l.orderedQty) || 0) * (Number(l.rate) || 0), 0);

  return (
    <Modal
      title={fixedCustomerName ? `New Order · ${fixedCustomerName}` : "Create Customer Order"}
      description="Select finished products for this customer. Partial deliveries can be recorded later."
      onClose={onClose}
      size="max-w-3xl"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!customerId) {
            toast.error("Please select a customer");
            return;
          }
          const validLines = lines.filter((l) => l.itemId && Number(l.orderedQty) > 0);
          if (validLines.length === 0) {
            toast.error("Add at least one product with quantity > 0");
            return;
          }
          createMutation.mutate({
            customer: customerId,
            notes: notes.trim(),
            items: validLines.map((l) => ({
              itemType: "Yantra",
              itemId: l.itemId,
              orderedQty: Number(l.orderedQty),
              rate: Number(l.rate) || 0,
            })),
          });
        }}
      >
        {!fixedCustomerId ? (
          <label className="block">
            <span className="form-label">Customer</span>
            <select className="form-field" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
              <option value="">-- Select customer --</option>
              {(customersQuery.data?.items || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="form-label mb-0">Order Products</span>
            <SecondaryButton
              className="min-h-[32px] px-3 py-1 text-xs"
              onClick={() => setLines((prev) => [...prev, { itemId: "", orderedQty: "1", rate: "" }])}
            >
              <Plus className="h-3.5 w-3.5" />
              Add product
            </SecondaryButton>
          </div>

          {lines.map((line, idx) => (
            <div key={idx} className="grid gap-2 rounded-2xl border border-slate-200/80 p-3 sm:grid-cols-[1fr_95px_115px_auto] dark:border-slate-800">
              <select
                className="form-field text-xs"
                value={line.itemId}
                onChange={(e) => updateLine(idx, { itemId: e.target.value })}
                required
              >
                <option value="">-- Select Product --</option>
                {yantras.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.code}) · {item.stock ?? 0} pcs in stock
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0.0001"
                step="any"
                className="form-field text-xs"
                placeholder="Qty"
                value={line.orderedQty}
                onChange={(e) => updateLine(idx, { orderedQty: e.target.value })}
                required
              />
              <input
                type="number"
                min="0"
                step="any"
                className="form-field text-xs"
                placeholder="Rate (INR)"
                value={line.rate}
                onChange={(e) => updateLine(idx, { rate: e.target.value })}
                required
              />
              <button
                type="button"
                disabled={lines.length === 1}
                onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-slate-700"
                aria-label="Remove product"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <label className="block">
          <span className="form-label">Order Notes (optional)</span>
          <input className="form-field" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery schedule or reference" />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-800">
          <div className="text-sm">
            <span className="text-slate-500">Order Total: </span>
            <strong className="text-lg font-extrabold text-slate-900 dark:text-white">{formatInr(totalAmount)}</strong>
          </div>
          <div className="flex gap-2">
            <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Order"}
            </PrimaryButton>
          </div>
        </div>
      </form>
    </Modal>
  );
}
