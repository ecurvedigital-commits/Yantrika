import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, Boxes, ClipboardCheck, Search, Sparkles } from "lucide-react";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner.js";
import { api, createIdempotencyKey } from "../services/api.js";
import { beepError, beepSuccess, cleanUnit } from "../utils/sound.js";

export default function Stocktake() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [target, setTarget] = useState(null);
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("Physical stocktake");
  const [tab, setTab] = useState("all");
  const [filterQuery, setFilterQuery] = useState("");

  const selectDirectItem = (itemType, item) => {
    setTarget({ itemType, item });
    setCounted(String(item.stock ?? 0));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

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

  const materialsQuery = useQuery({
    queryKey: ["materials", "stocktake-all"],
    queryFn: () => api.materials.list({ limit: 100 }),
  });

  const yantrasQuery = useQuery({
    queryKey: ["yantras", "stocktake-all"],
    queryFn: () => api.yantras.list({ limit: 100 }),
  });

  const recentAdjustments = useQuery({
    queryKey: ["movements", "adjustments"],
    queryFn: () => api.movements.list({ type: "ADJUSTMENT", limit: 10 }),
  });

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
      queryClient.invalidateQueries({ queryKey: ["movements"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const allItems = useMemo(() => {
    const mats = (materialsQuery.data?.items || []).map((m) => ({
      itemType: "Material",
      item: m,
    }));
    const prods = (yantrasQuery.data?.items || []).map((y) => ({
      itemType: "Yantra",
      item: { ...y, unit: y.unit || "pcs" },
    }));
    return [...prods, ...mats];
  }, [materialsQuery.data, yantrasQuery.data]);

  const filteredItems = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return allItems.filter(({ itemType, item }) => {
      if (tab === "materials" && itemType !== "Material") return false;
      if (tab === "yantras" && itemType !== "Yantra") return false;
      if (!q) return true;
      return (
        item.name?.toLowerCase().includes(q) ||
        item.code?.toLowerCase().includes(q) ||
        item.barcode?.toLowerCase().includes(q)
      );
    });
  }, [allItems, tab, filterQuery]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Audit & Reconciliation"
        title="Physical Stock Count"
        description="Scan a barcode or pick any Raw Material or Yantra Product below to update its physical stock count."
      />

      <Panel className="space-y-3 p-5">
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
              placeholder="Scan item barcode (MAT-... or PRD-...)..."
              className="form-field pl-11"
            />
          </div>
          <PrimaryButton type="submit">Find</PrimaryButton>
        </form>

        <div className="flex flex-col gap-2 border-t border-slate-200/70 pt-3 sm:flex-row sm:items-center dark:border-slate-800">
          <select
            className="form-field flex-1 text-xs"
            value=""
            aria-label="Pick material or product"
            onChange={(e) => {
              const val = e.target.value;
              if (!val) return;
              const [t, id] = val.split(":");
              const found = allItems.find((x) => x.itemType === t && x.item.id === id);
              if (found) selectDirectItem(found.itemType, found.item);
            }}
          >
            <option value="">-- Or select any Material or Yantra Product to update stock --</option>
            <optgroup label="Finished Products (Yantras)">
              {(yantrasQuery.data?.items || []).map((y) => (
                <option key={y.id} value={`Yantra:${y.id}`}>
                  {y.name} ({y.barcode}) — Stock: {y.stock ?? 0} pcs
                </option>
              ))}
            </optgroup>
            <optgroup label="Raw Materials">
              {(materialsQuery.data?.items || []).map((m) => (
                <option key={m.id} value={`Material:${m.id}`}>
                  {m.name} ({m.barcode}) — Stock: {m.stock ?? 0} {cleanUnit(m.unit)}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </Panel>

      {target ? (
        <Panel className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase text-indigo-600">
                {target.itemType} · {target.item.code} · <span className="font-mono">{target.item.barcode}</span>
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{target.item.name}</h2>
              <p className="text-xs text-slate-500">
                System stock: <strong>{target.item.stock} {cleanUnit(target.item.unit)}</strong>
              </p>
            </div>
            <SecondaryButton className="min-h-[32px] px-3 py-1 text-xs" onClick={() => setTarget(null)}>
              Clear
            </SecondaryButton>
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
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="form-label">Physical counted stock ({cleanUnit(target.item.unit)})</span>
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
            </div>
            <PrimaryButton type="submit" disabled={adjustMutation.isPending}>
              <ClipboardCheck className="h-4 w-4" />
              {adjustMutation.isPending ? "Saving..." : "Save adjustment"}
            </PrimaryButton>
          </form>
        </Panel>
      ) : null}

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("all")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                tab === "all" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              All ({allItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("yantras")}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                tab === "yantras" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Products ({yantrasQuery.data?.items?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("materials")}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                tab === "materials" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Boxes className="h-3.5 w-3.5" />
              Raw Materials ({materialsQuery.data?.items?.length || 0})
            </button>
          </div>
          <label className="relative block w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter name or barcode..."
              className="form-field pl-9 py-2 text-xs"
            />
          </label>
        </div>
        <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {filteredItems.map(({ itemType, item }) => (
            <div key={`${itemType}-${item.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      itemType === "Yantra"
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    }`}
                  >
                    {itemType === "Yantra" ? "Product" : "Material"}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">{item.name}</span>
                  <span className="font-mono text-slate-500">{item.barcode}</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-extrabold text-slate-900 dark:text-white">
                  {item.stock ?? 0} {cleanUnit(item.unit)}
                </span>
                <SecondaryButton
                  className="min-h-[30px] px-3 py-1 text-xs"
                  onClick={() => selectDirectItem(itemType, item)}
                >
                  Update Stock
                </SecondaryButton>
              </div>
            </div>
          ))}
          {filteredItems.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No items match your filter.</p>
          ) : null}
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Physical Count Adjustments</h2>
        </div>
        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {(recentAdjustments.data?.items || []).map((a) => {
            const unit = cleanUnit(a.item?.unit);
            const oldStock = (a.balanceAfter ?? 0) - (a.quantity ?? 0);
            return (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">{a.item?.name}</span>
                  <span className="ml-2 font-mono text-slate-500">{a.item?.barcode}</span>
                  <span className="ml-2 text-slate-400">
                    · {a.note || "Stocktake"} · {a.performedBy?.name || "Staff"} · {new Date(a.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">
                    {oldStock} → <strong>{a.balanceAfter}</strong> {unit}
                  </span>
                  <span className={`font-extrabold ${a.quantity >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    ({a.quantity >= 0 ? `+${a.quantity}` : a.quantity} {unit})
                  </span>
                </div>
              </div>
            );
          })}
          {(recentAdjustments.data?.items || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No physical stock adjustments recorded yet.</p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
