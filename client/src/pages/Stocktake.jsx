import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, ClipboardCheck } from "lucide-react";
import { PageHeader, Panel, PrimaryButton } from "../components/PageHeader.jsx";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner.js";
import { api, createIdempotencyKey } from "../services/api.js";
import { beepError, beepSuccess } from "../utils/sound.js";

export default function Stocktake() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [target, setTarget] = useState(null);
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("Physical stocktake");

  const lookup = async (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setCode("");
    try {
      const res = await api.barcode.resolve(trimmed);
      if (res.type === "order") {
        beepError();
        toast.error("Scan a Material or Yantra barcode for stocktake.");
        return;
      }
      beepSuccess();
      setTarget(res);
      setCounted(String(res.item.stock));
    } catch (err) {
      beepError();
      toast.error(err.message);
    }
  };

  useBarcodeScanner({ onScan: lookup });

  const adjustMutation = useMutation({
    mutationFn: (payload) => api.stocktake(payload),
    onSuccess: (res) => {
      beepSuccess();
      toast.success(`Adjusted ${res.item.name} to ${res.item.stock}`);
      setTarget(null);
      setCounted("");
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      queryClient.invalidateQueries({ queryKey: ["yantras"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Audit & Reconciliation"
        title="Stock Adjustment (Stocktake)"
        description="Scan an item and enter the physical count; the system records an ADJUSTMENT movement."
      />

      <Panel className="p-5">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            lookup(code);
          }}
        >
          <div className="relative flex flex-1 items-center">
            <Barcode className="pointer-events-none absolute left-3.5 h-5 w-5 text-indigo-500" />
            <input
              autoFocus
              data-barcode-input="true"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Scan item barcode..."
              className="form-field pl-11"
            />
          </div>
          <PrimaryButton type="submit">Find</PrimaryButton>
        </form>
      </Panel>

      {target ? (
        <Panel className="space-y-4 p-6">
          <div>
            <span className="text-xs font-bold uppercase text-indigo-600">
              {target.itemType} · {target.item.code}
            </span>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{target.item.name}</h2>
            <p className="text-xs text-slate-500">
              System stock: <strong>{target.item.stock}</strong> {target.item.unit || "pcs"}
            </p>
          </div>

          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              adjustMutation.mutate({
                itemType: target.itemType,
                materialId: target.itemType === "Material" ? target.item.id : undefined,
                yantraId: target.itemType === "Yantra" ? target.item.id : undefined,
                newStock: Number(counted),
                note: note.trim() || "Stocktake adjustment",
                idempotencyKey: createIdempotencyKey("stk"),
              });
            }}
          >
            <label className="block">
              <span className="form-label">Physical counted stock</span>
              <input
                type="number"
                min="0"
                step="any"
                className="form-field text-lg font-bold"
                value={counted}
                onChange={(e) => setCounted(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="form-label">Reason / Note</span>
              <input className="form-field" value={note} onChange={(e) => setNote(e.target.value)} required />
            </label>
            <PrimaryButton type="submit" disabled={adjustMutation.isPending}>
              <ClipboardCheck className="h-4 w-4" />
              Save adjustment
            </PrimaryButton>
          </form>
        </Panel>
      ) : null}
    </div>
  );
}
