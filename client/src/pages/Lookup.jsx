import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, Camera, History, Search } from "lucide-react";
import { CameraBarcodeModal } from "../components/CameraBarcodeModal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner.js";
import { api } from "../services/api.js";
import { beepError, beepSuccess, formatInr } from "../utils/sound.js";

export default function Lookup() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);
  const [scanHistory, setScanHistory] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("yantrika-lookup-history") || "[]");
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(false);
  const [showCamera, setShowCamera] = useState(false);

  const recentOrders = useQuery({
    queryKey: ["orders", "lookup-recent"],
    queryFn: () => api.orders.list({ limit: 8 }),
  });

  const lookup = async (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setCode("");
    setLoading(true);
    try {
      const data = await api.barcode.resolve(trimmed);
      beepSuccess();
      setResult(data);
      setScanHistory((prev) => {
        const next = [
          {
            id: `${Date.now()}-${trimmed}`,
            code: data.item.barcode || data.item.orderNumber || trimmed,
            type: data.type,
            name: data.item.name || data.item.orderNumber,
            at: new Date().toLocaleTimeString("en-IN"),
          },
          ...prev.filter((h) => h.code !== (data.item.barcode || data.item.orderNumber || trimmed)).slice(0, 9),
        ];
        try {
          sessionStorage.setItem("yantrika-lookup-history", JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    } catch (err) {
      beepError();
      setResult(null);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useBarcodeScanner({ onScan: lookup, enabled: !showCamera });

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Instant lookup"
        title="Product & Order Lookup"
        description="Scan any material, yantra, or order barcode to inspect stock, BOM, orders, and recent movements."
      />

      <Panel className="p-5">
        <form
          className="flex flex-col gap-3 sm:flex-row"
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
              placeholder="Scan or enter barcode (e.g. MAT-000001, PRD-000001, or ORD-001)..."
              className="form-field pl-11"
            />
          </div>
          <PrimaryButton type="submit" disabled={loading}>
            <Search className="h-4 w-4" />
            {loading ? "Looking up..." : "Lookup"}
          </PrimaryButton>
          <SecondaryButton onClick={() => setShowCamera(true)}>
            <Camera className="h-4 w-4" />
          </SecondaryButton>
        </form>
      </Panel>

      {result?.type === "material" ? (
        <Panel className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Material · {result.item.code} · {result.item.barcode}
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{result.item.name}</h2>
              <p className="text-xs text-slate-500">
                {result.item.specification} · {result.item.warehouse} · Price: {formatInr(result.item.sellingPrice)}
              </p>
            </div>
            <div className="rounded-2xl bg-indigo-500/10 px-4 py-2 text-right">
              <span className="block text-[11px] font-semibold text-slate-500">In stock</span>
              <span className="text-xl font-extrabold text-indigo-600 dark:text-indigo-300">
                {result.item.stock} {result.item.unit}
              </span>
            </div>
          </div>
          {result.item.usedIn?.length ? (
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500">Used in Yantras</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {result.item.usedIn.map((y) => (
                  <span key={y.id} className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold dark:bg-slate-800">
                    {y.name} ({y.code})
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </Panel>
      ) : result?.type === "yantra" ? (
        <Panel className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Yantra · {result.item.code} · {result.item.barcode}
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{result.item.name}</h2>
              <p className="text-xs text-slate-500">
                {result.item.size} · Price: {formatInr(result.item.sellingPrice)}
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 px-4 py-2 text-right">
              <span className="block text-[11px] font-semibold text-slate-500">Finished stock</span>
              <span className="text-xl font-extrabold text-emerald-600 dark:text-emerald-300">
                {result.item.stock} pcs
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase text-slate-500">Bill of Materials</h3>
            {result.item.materials.map((m) => (
              <div key={m.materialId} className="flex justify-between rounded-xl border border-slate-200/70 px-3 py-2 text-sm dark:border-slate-800">
                <span className="font-semibold">{m.name}</span>
                <span className="text-xs text-slate-500">
                  {m.quantity} {m.unit}/unit · Stock: {m.stock}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      ) : result?.type === "order" ? (
        <Panel className="space-y-4 p-6">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">Order · {result.item.orderNumber}</span>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {result.item.yantra?.name} × {result.item.quantity}
          </h2>
          <p className="text-xs text-slate-500">
            Customer: {result.item.customer} · Status: <strong>{result.item.status}</strong>
          </p>
          <div className="space-y-1.5">
            {result.item.requirements.map((r) => (
              <div key={r.materialId} className="flex justify-between rounded-xl border border-slate-200/70 px-3 py-2 text-sm dark:border-slate-800">
                <span>{r.name}</span>
                <span className={r.shortage > 0 ? "font-bold text-rose-600" : "text-emerald-600"}>
                  Need {r.required} {r.unit} (Stock: {r.available})
                </span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {showCamera ? <CameraBarcodeModal onDetected={lookup} onClose={() => setShowCamera(false)} /> : null}

      <div className="grid gap-6 md:grid-cols-2">
        <Panel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
            <History className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Barcode Scans</h2>
          </div>
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {scanHistory.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => lookup(h.code)}
                className="flex w-full items-center justify-between px-5 py-3 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{h.code}</span>
                  <span className="ml-2 font-semibold text-slate-700 dark:text-slate-200">{h.name}</span>
                </div>
                <span className="text-slate-400">{h.at}</span>
              </button>
            ))}
            {scanHistory.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">Scan a barcode above to build scan history.</p>
            ) : null}
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <div className="border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Previous Orders (Click to Inspect)</h2>
          </div>
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {(recentOrders.data?.items || []).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => lookup(o.barcode || o.orderNumber)}
                className="flex w-full items-center justify-between px-5 py-3 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{o.orderNumber}</span>
                  <span className="ml-2 font-semibold text-slate-700 dark:text-slate-200">
                    {o.yantra?.name} × {o.quantity}
                  </span>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {o.status}
                </span>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
