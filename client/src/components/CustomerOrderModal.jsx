import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Plus, Trash2 } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { PrimaryButton, SecondaryButton } from "./PageHeader.jsx";
import { api } from "../services/api.js";
import { cleanUnit, formatInr } from "../utils/sound.js";

export function CustomerOrderModal({ fixedCustomerId, fixedCustomerName, onClose, onCreated }) {
  const queryClient = useQueryClient();
  const [customerId, setCustomerId] = useState(fixedCustomerId || "");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState([{ itemType: "Material", itemId: "", orderedQty: "1", rate: "" }]);

  const customersQuery = useQuery({
    queryKey: ["customers", "dropdown"],
    queryFn: () => api.customers.list({ limit: 100 }),
    enabled: !fixedCustomerId,
  });

  const materialsQuery = useQuery({
    queryKey: ["materials", "dropdown"],
    queryFn: () => api.materials.list({ limit: 100 }),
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
      onCreated?.(res.order);
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const materials = materialsQuery.data?.items || [];
  const yantras = yantrasQuery.data?.items || [];

  const updateLine = (idx, patch) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next = { ...line, ...patch };
        if (patch.itemId !== undefined || patch.itemType !== undefined) {
          const pool = next.itemType === "Yantra" ? yantras : materials;
          const found = pool.find((x) => x.id === next.itemId);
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
      description="Order materials or products. Partial deliveries can be recorded later."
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
            toast.error("Add at least one item with quantity > 0");
            return;
          }
          createMutation.mutate({
            customer: customerId,
            notes: notes.trim(),
            items: validLines.map((l) => ({
              itemType: l.itemType,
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
            <span className="form-label mb-0">Order Items</span>
            <SecondaryButton
              className="min-h-[32px] px-3 py-1 text-xs"
              onClick={() => setLines((prev) => [...prev, { itemType: "Material", itemId: "", orderedQty: "1", rate: "" }])}
            >
              <Plus className="h-3.5 w-3.5" />
              Add item
            </SecondaryButton>
          </div>

          {lines.map((line, idx) => {
            const pool = line.itemType === "Yantra" ? yantras : materials;
            return (
              <div key={idx} className="grid gap-2 rounded-2xl border border-slate-200/80 p-3 sm:grid-cols-[120px_1fr_95px_105px_auto] dark:border-slate-800">
                <select
                  className="form-field text-xs"
                  value={line.itemType}
                  onChange={(e) => updateLine(idx, { itemType: e.target.value, itemId: "", rate: "" })}
                >
                  <option value="Material">Material</option>
                  <option value="Yantra">Product</option>
                </select>
                <select
                  className="form-field text-xs"
                  value={line.itemId}
                  onChange={(e) => updateLine(idx, { itemId: e.target.value })}
                  required
                >
                  <option value="">-- Select {line.itemType} --</option>
                  {pool.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.stock} {cleanUnit(item.unit)} in stock)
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
                  aria-label="Remove item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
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
