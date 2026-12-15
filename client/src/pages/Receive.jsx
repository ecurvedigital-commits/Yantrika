import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, Camera, CheckCircle2, PackagePlus, Plus, Trash2 } from "lucide-react";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { CameraBarcodeModal } from "../components/CameraBarcodeModal.jsx";
import { LottieBadge } from "../components/LottieBadge.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner.js";
import { api, createIdempotencyKey } from "../services/api.js";
import { beepError, beepSuccess } from "../utils/sound.js";

export default function Receive() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();
  const scanRef = useRef(null);

  const [scanInput, setScanInput] = useState("");
  const [showCamera, setShowCamera] = useState(false);
  const [flash, setFlash] = useState("");
  const [supplier, setSupplier] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState([]);
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey("grn"));
  const [receiptDone, setReceiptDone] = useState(null);

  // Quick-create unknown barcode modal
  const [unknownCode, setUnknownCode] = useState(null);
  const [quickMat, setQuickMat] = useState({ name: "", unit: "pcs", warehouse: "Main Godown A", minimumStock: "20", costPrice: "0", sellingPrice: "0" });

  const addScannedItem = (res) => {
    const { item, itemType } = res;
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id && l.itemType === itemType);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        {
          itemType,
          itemId: item.id,
          barcode: item.barcode,
          code: item.code,
          name: item.name,
          spec: item.specification || item.size || "",
          unit: item.unit || "pcs",
          stock: item.stock,
          warehouse: item.warehouse || "Finished Goods",
          image: item.image,
          qty: 1,
          costPrice: item.costPrice ?? 0,
          batchNo: "",
        },
        ...prev,
      ];
    });
  };

  const handleBarcode = async (raw) => {
    const code = raw.trim();
    if (!code) return;
    setScanInput("");
    setReceiptDone(null);
    try {
      const res = await api.barcode.resolve(code);
      if (res.type === "order") {
        beepError();
        toast.error("That is an Order barcode. Scan a Material or Yantra barcode.");
        return;
      }
      beepSuccess();
      setFlash("success");
      setTimeout(() => setFlash(""), 350);
      addScannedItem(res);
    } catch (err) {
      beepError();
      setFlash("error");
      setTimeout(() => setFlash(""), 350);
      if (err.code === "BARCODE_NOT_FOUND") {
        setUnknownCode(code);
      } else {
        toast.error(err.message);
      }
    }
  };

  useBarcodeScanner({ onScan: handleBarcode, enabled: !unknownCode && !showCamera });

  const recentReceipts = useQuery({
    queryKey: ["receipts", "recent"],
    queryFn: () => api.receipts.list({ limit: 8 }),
  });

  const receiptMutation = useMutation({
    mutationFn: (payload) => api.receipts.create(payload),
    onSuccess: (res) => {
      beepSuccess();
      setReceiptDone(res.receipt);
      setLines([]);
      setSupplier("");
      setInvoiceNo("");
      setNotes("");
      setIdemKey(createIdempotencyKey("grn"));
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      queryClient.invalidateQueries({ queryKey: ["yantras"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
      toast.success(`Posted ${res.receipt.grnNumber}`);
    },
    onError: (err) => {
      beepError();
      toast.error(err.message);
    },
  });

  const quickCreateMutation = useMutation({
    mutationFn: (payload) => api.materials.create(payload),
    onSuccess: (res) => {
      beepSuccess();
      toast.success(`Created ${res.material.name} with barcode ${res.material.barcode}`);
      addScannedItem({ itemType: "Material", item: res.material });
      setUnknownCode(null);
      setQuickMat({ name: "", unit: "pcs", warehouse: "Main Godown A", minimumStock: "20", costPrice: "0", sellingPrice: "0" });
      queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Purchase & Stock IN (GRN)"
        title="Receive Stock from Suppliers"
        description="Scan purchased raw material barcodes (MAT-xxxxxx) with your scanner to record a Goods Receipt and add stock."
        action={
          <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            Scanner ready
          </div>
        }
      />

      <Panel
        className={`p-5 transition ${
          flash === "success"
            ? "ring-4 ring-emerald-500/40"
            : flash === "error"
              ? "ring-4 ring-rose-500/40"
              : ""
        }`}
      >
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            handleBarcode(scanInput);
          }}
        >
          <div className="relative flex flex-1 items-center">
            <Barcode className="pointer-events-none absolute left-3.5 h-5 w-5 text-indigo-500" />
            <input
              ref={scanRef}
              autoFocus
              data-barcode-input="true"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Scan barcode here or type barcode + Enter..."
              aria-label="Scan barcode"
              className="form-field pl-11 text-base font-semibold"
            />
          </div>
          <PrimaryButton type="submit">Add item</PrimaryButton>
          <SecondaryButton onClick={() => setShowCamera(true)}>
            <Camera className="h-4 w-4" />
            Camera
          </SecondaryButton>
        </form>
      </Panel>

      {receiptDone ? (
        <Panel className="flex flex-col items-center p-8 text-center">
          <LottieBadge type="success" className="h-20 w-20" fallback={<CheckCircle2 className="h-12 w-12 text-emerald-500" />} />
          <h2 className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
            Goods Receipt {receiptDone.grnNumber} Posted
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {receiptDone.lines.length} item(s) received and stock updated atomically.
          </p>
          <PrimaryButton className="mt-4" onClick={() => { setReceiptDone(null); scanRef.current?.focus(); }}>
            Start next receipt
          </PrimaryButton>
        </Panel>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-4 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Items received in this session ({lines.length})
            </h2>
            {lines.length ? (
              <button type="button" onClick={() => setLines([])} className="text-xs font-semibold text-rose-600 hover:underline">
                Clear all
              </button>
            ) : null}
          </div>

          {lines.length ? (
            <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {lines.map((line, idx) => (
                <div key={`${line.itemType}-${line.itemId}`} className="grid gap-3 p-4 sm:grid-cols-[1fr_7rem_7rem_7rem_auto] sm:items-center">
                  <div className="flex items-center gap-3 min-w-0">
                    {line.image ? (
                      <img src={api.imageUrl(line.image)} alt={line.name} className="h-11 w-11 rounded-xl object-cover" />
                    ) : (
                      <BubbleIcon icon={PackagePlus} tone="emerald" size="sm" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{line.name}</p>
                      <p className="text-xs text-slate-500">
                        {line.barcode} · Current: {line.stock} {line.unit}
                      </p>
                    </div>
                  </div>

                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-500">Qty ({line.unit})</span>
                    <input
                      type="number"
                      min="0.0001"
                      step="any"
                      className="form-field font-bold"
                      value={line.qty}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...next[idx], qty: Number(e.target.value) || 0 };
                        setLines(next);
                      }}
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-500">Cost (INR)</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-field"
                      value={line.costPrice}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...next[idx], costPrice: Number(e.target.value) || 0 };
                        setLines(next);
                      }}
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-500">Batch / Lot</span>
                    <input
                      type="text"
                      className="form-field"
                      placeholder="Optional"
                      value={line.batchNo}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...next[idx], batchNo: e.target.value };
                        setLines(next);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    aria-label={`Remove ${line.name}`}
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <LottieBadge type="barcodeScan" className="h-16 w-16" />
              <p className="mt-2 text-sm font-semibold text-slate-500">Scan a material or product barcode to begin.</p>
            </div>
          )}
        </Panel>

        <Panel className="h-fit space-y-4 p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Receipt details</h2>
          <label className="block">
            <span className="form-label">Supplier name (optional)</span>
            <input className="form-field" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="e.g. Shree Copper Works" />
          </label>
          <label className="block">
            <span className="form-label">Challan / Invoice No.</span>
            <input className="form-field" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="SUP-2026-089" />
          </label>
          <label className="block">
            <span className="form-label">Notes</span>
            <textarea rows={2} className="form-field" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <PrimaryButton
            className="w-full py-3"
            disabled={lines.length === 0 || receiptMutation.isPending}
            onClick={() =>
              receiptMutation.mutate({
                supplier: supplier.trim(),
                invoiceNo: invoiceNo.trim(),
                notes: notes.trim(),
                idempotencyKey: idemKey,
                lines: lines.map((l) => ({
                  itemType: l.itemType,
                  itemId: l.itemId,
                  qty: Number(l.qty),
                  costPrice: Number(l.costPrice) || 0,
                  batchNo: l.batchNo.trim(),
                })),
              })
            }
          >
            {receiptMutation.isPending ? "Posting GRN..." : "Confirm receipt"}
          </PrimaryButton>
        </Panel>
      </div>

      {showCamera ? <CameraBarcodeModal onDetected={handleBarcode} onClose={() => setShowCamera(false)} /> : null}

      <Panel className="overflow-hidden">
        <div className="border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Received Stock &amp; Barcodes</h2>
        </div>
        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {(recentReceipts.data?.items || []).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <div>
                <span className="font-mono font-bold text-emerald-600">{r.grnNumber}</span>
                <span className="ml-2 text-slate-500">{new Date(r.createdAt).toLocaleString("en-IN")}</span>
                {r.supplier ? <span className="ml-2 font-semibold">· {r.supplier}</span> : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(r.lines || []).map((l, i) => (
                  <span key={i} className="rounded-lg bg-slate-100 px-2 py-0.5 font-semibold dark:bg-slate-800">
                    {l.name} ({l.barcode}) × {l.qty} {l.unit}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {(recentReceipts.data?.items || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No previous receipts yet.</p>
          ) : null}
        </div>
      </Panel>

      {unknownCode ? (
        <Modal
          title="Barcode not found"
          description={`Barcode "${unknownCode}" is not linked to any item. ${isStaff ? "Create a new material with this barcode?" : "Ask a manager or admin to register this barcode."}`}
          onClose={() => setUnknownCode(null)}
        >
          {isStaff ? (
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                quickCreateMutation.mutate({
                  name: quickMat.name,
                  barcode: unknownCode,
                  unit: quickMat.unit,
                  warehouse: quickMat.warehouse,
                  minimumStock: Number(quickMat.minimumStock) || 0,
                  costPrice: Number(quickMat.costPrice) || 0,
                  sellingPrice: Number(quickMat.sellingPrice) || 0,
                  stock: 0,
                });
              }}
            >
              <label className="block sm:col-span-2">
                <span className="form-label">Material name</span>
                <input className="form-field" value={quickMat.name} onChange={(e) => setQuickMat({ ...quickMat, name: e.target.value })} required />
              </label>
              <label className="block">
                <span className="form-label">Unit</span>
                <input className="form-field" value={quickMat.unit} onChange={(e) => setQuickMat({ ...quickMat, unit: e.target.value })} required />
              </label>
              <label className="block">
                <span className="form-label">Warehouse</span>
                <input className="form-field" value={quickMat.warehouse} onChange={(e) => setQuickMat({ ...quickMat, warehouse: e.target.value })} />
              </label>
              <label className="block">
                <span className="form-label">Cost price (INR)</span>
                <input type="number" min="0" className="form-field" value={quickMat.costPrice} onChange={(e) => setQuickMat({ ...quickMat, costPrice: e.target.value })} />
              </label>
              <label className="block">
                <span className="form-label">Selling price (INR)</span>
                <input type="number" min="0" className="form-field" value={quickMat.sellingPrice} onChange={(e) => setQuickMat({ ...quickMat, sellingPrice: e.target.value })} />
              </label>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <SecondaryButton onClick={() => setUnknownCode(null)}>Cancel</SecondaryButton>
                <PrimaryButton type="submit" disabled={quickCreateMutation.isPending}>
                  <Plus className="h-4 w-4" />
                  Create &amp; add
                </PrimaryButton>
              </div>
            </form>
          ) : (
            <div className="flex justify-end">
              <SecondaryButton onClick={() => setUnknownCode(null)}>Close</SecondaryButton>
            </div>
          )}
        </Modal>
      ) : null}
    </div>
  );
}
