import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, ClipboardCheck, History, PackageCheck, PackagePlus, Search, ShoppingCart, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { BarcodeLabelModal } from "../components/BarcodeLabelModal.jsx";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api, createIdempotencyKey } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

export default function Products() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [addTarget, setAddTarget] = useState(null);
  const [addQty, setAddQty] = useState("10");
  const [addNote, setAddNote] = useState("");
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [countedStock, setCountedStock] = useState("0");
  const [adjustNote, setAdjustNote] = useState("Finished stock count");
  const [labelTarget, setLabelTarget] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["yantras", "products", query],
    queryFn: () => api.yantras.list({ q: query.trim(), limit: 100 }),
  });

  const historyQuery = useQuery({
    queryKey: ["movements", "product", historyTarget?.id],
    queryFn: () => api.movements.list({ yantraId: historyTarget.id, limit: 30 }),
    enabled: Boolean(historyTarget),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["yantras"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["movements"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    queryClient.invalidateQueries({ queryKey: ["alerts"] });
  };

  const addStockMutation = useMutation({
    mutationFn: (payload) => api.movements.create(payload),
    onSuccess: (res) => {
      toast.success(`Added stock for ${res.item.name}. Available: ${res.item.stock} pcs`);
      invalidate();
      setAddTarget(null);
      setAddQty("10");
      setAddNote("");
    },
    onError: (err) => toast.error(err.message),
  });

  const adjustMutation = useMutation({
    mutationFn: (payload) => api.stocktake(payload),
    onSuccess: (res) => {
      toast.success(`Adjusted ${res.item.name} stock to ${res.item.stock} pcs`);
      invalidate();
      setAdjustTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const allProducts = data?.items || [];
  const categories = [...new Set(allProducts.map((p) => p.category).filter(Boolean))].sort();
  const filtered = allProducts.filter((p) => {
    if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
    const stock = p.stock ?? 0;
    if (statusFilter === "in_stock") return stock > 0;
    if (statusFilter === "out") return stock === 0;
    return true;
  });

  const totalUnits = allProducts.reduce((sum, p) => sum + (p.stock ?? 0), 0);
  const outOfStock = allProducts.filter((p) => (p.stock ?? 0) === 0).length;
  const totalValue = allProducts.reduce((sum, p) => sum + (p.stock ?? 0) * (p.sellingPrice ?? 0), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Finished Goods"
        title="Products & Stock Management"
        description="View all finished yantra products, available stock, selling prices, barcodes, and stock adjustments."
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/pos">
              <PrimaryButton>
                <ShoppingCart className="h-4 w-4" />
                Open POS Billing
              </PrimaryButton>
            </Link>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel className="flex items-center gap-4 p-4">
          <BubbleIcon icon={Sparkles} tone="indigo" size="md" />
          <div>
            <p className="text-xs font-semibold text-slate-500">Total products</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{allProducts.length}</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-4 p-4">
          <BubbleIcon icon={PackageCheck} tone="emerald" size="md" />
          <div>
            <p className="text-xs font-semibold text-slate-500">Finished units in stock</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{totalUnits}</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-4 p-4">
          <BubbleIcon icon={PackagePlus} tone="rose" size="md" />
          <div>
            <p className="text-xs font-semibold text-slate-500">Out of stock</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{outOfStock}</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-4 p-4">
          <BubbleIcon icon={ShoppingCart} tone="sky" size="md" />
          <div>
            <p className="text-xs font-semibold text-slate-500">Stock retail value</p>
            <p className="text-xl font-extrabold text-slate-900 dark:text-white">{formatInr(totalValue)}</p>
          </div>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 p-4 dark:border-slate-800">
          <label className="relative block w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search product, code, barcode..."
              className="form-field pl-10"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <select
              className="form-field w-auto py-1.5 text-xs font-semibold"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {[
              { id: "all", label: "All" },
              { id: "in_stock", label: "In Stock" },
              { id: "out", label: "Out of Stock" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === tab.id
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Barcode</th>
                <th className="px-4 py-3 text-right font-semibold">Selling Price</th>
                <th className="px-4 py-3 text-right font-semibold">Stock Available</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {filtered.map((p) => {
                const stock = p.stock ?? 0;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {p.image ? (
                          <img src={api.imageUrl(p.image)} alt={p.name} className="h-10 w-10 rounded-xl object-cover" />
                        ) : (
                          <BubbleIcon icon={Sparkles} tone="indigo" size="sm" />
                        )}
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{p.name}</p>
                          <p className="text-xs text-slate-500">
                            {p.code} {p.size ? `· ${p.size}` : ""} · {p.materials?.length ?? 0} BOM items
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {p.barcode}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatInr(p.sellingPrice ?? 0)}{" "}
                      <span className="text-[11px] text-slate-400">+{p.taxPercent ?? 12}% GST</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          stock === 0
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                            : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {stock} pcs
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {isStaff ? (
                          <>
                            <SecondaryButton
                              className="min-h-[34px] px-3 py-1 text-xs"
                              onClick={() => setAddTarget(p)}
                            >
                              + Add Stock
                            </SecondaryButton>
                            <button
                              type="button"
                              title="Adjust / Stocktake"
                              aria-label={`Adjust stock for ${p.name}`}
                              onClick={() => {
                                setAdjustTarget(p);
                                setCountedStock(String(stock));
                              }}
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                            >
                              <ClipboardCheck className="h-4 w-4" />
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button"
                          title="Stock history"
                          aria-label={`Stock history for ${p.name}`}
                          onClick={() => setHistoryTarget(p)}
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Print barcode label"
                          aria-label={`Barcode label for ${p.name}`}
                          onClick={() =>
                            setLabelTarget({
                              itemType: "Yantra",
                              id: p.id,
                              code: p.code,
                              barcode: p.barcode,
                              name: p.name,
                              spec: p.size || "Puja Yantra",
                              price: p.sellingPrice ?? 0,
                            })
                          }
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                        >
                          <Barcode className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    No products match your filter.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>

      {addTarget ? (
        <Modal
          title={`Add Finished Stock · ${addTarget.name}`}
          description={`Current stock: ${addTarget.stock ?? 0} pcs · Barcode: ${addTarget.barcode}`}
          onClose={() => setAddTarget(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              addStockMutation.mutate({
                itemType: "Yantra",
                yantraId: addTarget.id,
                type: "INBOUND",
                quantity: Number(addQty),
                note: addNote.trim() || "Finished stock added",
                idempotencyKey: createIdempotencyKey("prd-in"),
              });
            }}
          >
            <label className="block">
              <span className="form-label">Quantity to add (pcs)</span>
              <input
                type="number"
                min="1"
                step="1"
                className="form-field text-lg font-bold"
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="form-label">Note</span>
              <input
                className="form-field"
                value={addNote}
                onChange={(e) => setAddNote(e.target.value)}
                placeholder="Batch / opening finished stock"
              />
            </label>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setAddTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={addStockMutation.isPending}>
                Confirm Add Stock
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {adjustTarget ? (
        <Modal
          title={`Adjust Stock · ${adjustTarget.name}`}
          description={`System stock: ${adjustTarget.stock ?? 0} pcs`}
          onClose={() => setAdjustTarget(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              adjustMutation.mutate({
                itemType: "Yantra",
                yantraId: adjustTarget.id,
                newStock: Number(countedStock),
                note: adjustNote.trim() || "Stocktake adjustment",
                idempotencyKey: createIdempotencyKey("prd-adj"),
              });
            }}
          >
            <label className="block">
              <span className="form-label">Exact counted stock (pcs)</span>
              <input
                type="number"
                min="0"
                step="1"
                className="form-field text-lg font-bold"
                value={countedStock}
                onChange={(e) => setCountedStock(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="form-label">Reason / Note</span>
              <input
                className="form-field"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                required
              />
            </label>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setAdjustTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={adjustMutation.isPending}>
                Save Adjustment
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {historyTarget ? (
        <Modal
          title={`Stock History · ${historyTarget.name}`}
          description={`${historyTarget.code} · ${historyTarget.barcode}`}
          onClose={() => setHistoryTarget(null)}
          size="max-w-xl"
        >
          {historyQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">Loading movements...</p>
          ) : historyQuery.data?.items?.length ? (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {historyQuery.data.items.map((mv) => (
                <div key={mv.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {mv.type} · {mv.performedBy?.name || "System"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(mv.createdAt).toLocaleString("en-IN")} {mv.note ? `· ${mv.note}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-extrabold ${mv.quantity >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {mv.quantity >= 0 ? `+${mv.quantity}` : mv.quantity} pcs
                    </p>
                    <p className="text-xs text-slate-500">Bal: {mv.balanceAfter} pcs</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-slate-500">No finished-goods movements yet.</p>
          )}
        </Modal>
      ) : null}

      {labelTarget ? <BarcodeLabelModal {...labelTarget} onClose={() => setLabelTarget(null)} onUpdated={invalidate} /> : null}
    </div>
  );
}
