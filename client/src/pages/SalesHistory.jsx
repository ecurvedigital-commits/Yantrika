import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronUp, Download, RotateCcw, Search, Trash2 } from "lucide-react";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { cleanUnit, formatInr } from "../utils/sound.js";

const MOVEMENT_TYPES = ["INBOUND", "OUTBOUND", "ADJUSTMENT", "PRODUCTION_USE", "PRODUCTION_IN", "RETURN"];

export default function SalesHistory() {
  const { isStaff, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("sales");
  const [expandedId, setExpandedId] = useState(null);

  // Sales filters
  const [salesFilters, setSalesFilters] = useState({ q: "", status: "", from: "", to: "" });
  // Materials / stock movements filters
  const [movFilters, setMovFilters] = useState({ type: "", materialId: "", from: "", to: "" });

  // Delete confirmation modal state
  const [deleteModal, setDeleteModal] = useState(null);
  // Return / Void modal state
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [returnReason, setReturnReason] = useState("Customer return");

  const salesQuery = useQuery({
    queryKey: ["sales", salesFilters],
    queryFn: () => api.sales.list({ ...salesFilters, limit: 100 }),
    enabled: tab === "sales",
  });

  const movementsQuery = useQuery({
    queryKey: ["movements", "sales-tab", movFilters],
    queryFn: () => api.movements.list({ ...movFilters, limit: 100 }),
    enabled: tab === "materials",
  });

  const materialsQuery = useQuery({
    queryKey: ["materials", "history-filter"],
    queryFn: () => api.materials.list({ limit: 100 }),
    enabled: tab === "materials",
  });

  const invalidateHistory = () => {
    queryClient.invalidateQueries({ queryKey: ["sales"] });
    queryClient.invalidateQueries({ queryKey: ["movements"] });
    queryClient.invalidateQueries({ queryKey: ["materials"] });
    queryClient.invalidateQueries({ queryKey: ["yantras"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    queryClient.invalidateQueries({ queryKey: ["customer-detail"] });
    queryClient.invalidateQueries({ queryKey: ["customer-analytics"] });
  };

  const voidMutation = useMutation({
    mutationFn: ({ id, payload }) => api.sales.void(id, payload),
    onSuccess: (res) => {
      const st = res.sale.status === "PARTIAL_RETURN" ? "Partially returned" : "Voided";
      toast.success(`${st} ${res.sale.invoiceNumber} and restored stock`);
      setReturnTarget(null);
      invalidateHistory();
    },
    onError: (err) => toast.error(err.message),
  });

  const openReturnModal = (sale) => {
    const initial = {};
    for (const l of sale.lines || []) {
      const key = `${l.itemType}:${l.itemId}`;
      const remaining = Math.max(0, Number(l.qty) - Number(l.returnedQty || 0));
      initial[key] = (sale.lines || []).length === 1 ? String(remaining) : "0";
    }
    setReturnQuantities(initial);
    setReturnReason("Customer return");
    setReturnTarget(sale);
  };

  const deleteMutation = useMutation({
    mutationFn: async (target) => {
      if (target.kind === "sale-one") return api.sales.remove(target.id);
      if (target.kind === "sale-bulk") return api.sales.removeBulk(target.params);
      if (target.kind === "mov-one") return api.movements.remove(target.id);
      if (target.kind === "mov-bulk") return api.movements.removeBulk(target.params);
      return null;
    },
    onSuccess: (res) => {
      toast.success(res?.message || "History deleted");
      invalidateHistory();
      setDeleteModal(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const hasSalesFilter = Boolean(salesFilters.q || salesFilters.status || salesFilters.from || salesFilters.to);
  const hasMovFilter = Boolean(movFilters.type || movFilters.materialId || movFilters.from || movFilters.to);

  if ((tab === "sales" && salesQuery.isLoading) || (tab === "materials" && movementsQuery.isLoading)) {
    return <PageSkeleton />;
  }

  const sales = salesQuery.data?.items || [];
  const movements = movementsQuery.data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Billing & Inventory Ledger"
        title="Sales & Materials History"
        description="View POS invoices and all raw material / product stock updates, export CSV, or manage history records."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {isStaff ? (
              <a href={tab === "sales" ? api.sales.exportUrl(salesFilters) : api.movements.exportUrl(movFilters)}>
                <SecondaryButton>
                  <Download className="h-4 w-4" />
                  Export CSV
                </SecondaryButton>
              </a>
            ) : null}
            {isAdmin ? (
              <>
                {(tab === "sales" ? hasSalesFilter : hasMovFilter) ? (
                  <SecondaryButton
                    className="border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50"
                    onClick={() =>
                      setDeleteModal({
                        kind: tab === "sales" ? "sale-bulk" : "mov-bulk",
                        params: tab === "sales" ? salesFilters : movFilters,
                        title: `Delete filtered ${tab === "sales" ? "sales" : "material"} history?`,
                        desc: "All records matching your current filters will be permanently deleted.",
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Filtered
                  </SecondaryButton>
                ) : null}
                <SecondaryButton
                  className="border-rose-300 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60"
                  onClick={() =>
                    setDeleteModal({
                      kind: tab === "sales" ? "sale-bulk" : "mov-bulk",
                      params: { all: "true" },
                      title: `Delete ALL ${tab === "sales" ? "sales" : "material & stock"} history?`,
                      desc: "This permanently clears all records in this history tab across the system. Current stock counts remain unchanged.",
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                  Delete All History
                </SecondaryButton>
              </>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("sales")}
          className={`rounded-2xl px-4 py-2 text-sm font-bold transition ${
            tab === "sales"
              ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
              : "border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"
          }`}
        >
          POS Sales History
        </button>
        <button
          type="button"
          onClick={() => setTab("materials")}
          className={`rounded-2xl px-4 py-2 text-sm font-bold transition ${
            tab === "materials"
              ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
              : "border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"
          }`}
        >
          Materials &amp; Stock History
        </button>
      </div>

      {tab === "sales" ? (
        <>
          <Panel className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                className="form-field pl-10"
                placeholder="Search invoice, customer, phone..."
                value={salesFilters.q}
                onChange={(e) => setSalesFilters({ ...salesFilters, q: e.target.value })}
              />
            </label>
            <select
              className="form-field"
              value={salesFilters.status}
              onChange={(e) => setSalesFilters({ ...salesFilters, status: e.target.value })}
              aria-label="Filter sales status"
            >
              <option value="">All statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="PARTIAL_RETURN">Partial Return</option>
              <option value="VOIDED">Voided</option>
            </select>
            <input
              type="date"
              className="form-field"
              value={salesFilters.from}
              onChange={(e) => setSalesFilters({ ...salesFilters, from: e.target.value })}
              aria-label="From date"
            />
            <input
              type="date"
              className="form-field"
              value={salesFilters.to}
              onChange={(e) => setSalesFilters({ ...salesFilters, to: e.target.value })}
              aria-label="To date"
            />
          </Panel>

          <Panel className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Products Sold</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                {sales.map((s) => {
                  const isOpen = expandedId === s.id;
                  return (
                    <Fragment key={s.id}>
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                        <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {s.invoiceNumber}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(s.createdAt).toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3">{s.customerName}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {(s.lines || []).map((l, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                {l.name} × {l.qty}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold">{formatInr(s.grandTotal)}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              s.status === "COMPLETED"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : s.status === "PARTIAL_RETURN"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "bg-rose-500/15 text-rose-600"
                            }`}
                          >
                            {s.status === "PARTIAL_RETURN" ? "PARTIAL RETURN" : s.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isStaff && s.status !== "VOIDED" ? (
                              <SecondaryButton
                                className="min-h-[32px] px-3 py-1 text-xs"
                                onClick={() => openReturnModal(s)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Return / Void
                              </SecondaryButton>
                            ) : null}
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteModal({
                                    kind: "sale-one",
                                    id: s.id,
                                    title: `Delete ${s.invoiceNumber}?`,
                                    desc: "This removes the invoice record from sales history.",
                                  })
                                }
                                aria-label={`Delete ${s.invoiceNumber}`}
                                className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              aria-label={isOpen ? "Hide products" : "Show products"}
                              onClick={() => setExpandedId(isOpen ? null : s.id)}
                              className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                            >
                              {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="space-y-2">
                              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Invoice Breakdown · Subtotal {formatInr(s.subtotal)} · GST {formatInr(s.taxTotal)}
                                {s.discount > 0 ? ` · Discount -${formatInr(s.discount)}` : ""}
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {(s.lines || []).map((l, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950"
                                  >
                                    <div>
                                      <p className="font-bold text-slate-900 dark:text-white">{l.name}</p>
                                      <p className="text-slate-500">
                                        {l.barcode} · Qty: <strong>{l.qty} {cleanUnit(l.unit)}</strong>
                                      </p>
                                      <p className="text-slate-500">
                                        Price: <strong>{formatInr(l.unitPrice)}</strong> (+{l.taxPercent}% GST)
                                      </p>
                                    </div>
                                    <span className="font-extrabold text-slate-900 dark:text-white">
                                      {formatInr(l.lineTotal)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                      No sales recorded yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </Panel>
        </>
      ) : (
        <>
          <Panel className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <select
              className="form-field"
              value={movFilters.type}
              onChange={(e) => setMovFilters({ ...movFilters, type: e.target.value })}
              aria-label="Filter movement type"
            >
              <option value="">All types (Added / Updated / Used)</option>
              {MOVEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              className="form-field"
              value={movFilters.materialId}
              onChange={(e) => setMovFilters({ ...movFilters, materialId: e.target.value })}
              aria-label="Filter material"
            >
              <option value="">All materials</option>
              {(materialsQuery.data?.items || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.code})
                </option>
              ))}
            </select>
            <input
              type="date"
              className="form-field"
              value={movFilters.from}
              onChange={(e) => setMovFilters({ ...movFilters, from: e.target.value })}
              aria-label="From date"
            />
            <input
              type="date"
              className="form-field"
              value={movFilters.to}
              onChange={(e) => setMovFilters({ ...movFilters, to: e.target.value })}
              aria-label="To date"
            />
          </Panel>

          <Panel className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Item</th>
                  <th className="px-4 py-3 text-right font-semibold">Qty</th>
                  <th className="px-4 py-3 text-right font-semibold">Balance</th>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Note</th>
                  {isAdmin ? <th className="px-4 py-3 text-right font-semibold">Delete</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                {movements.map((row) => {
                  const positive = row.quantity >= 0;
                  const unit = cleanUnit(row.item?.unit);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3 text-xs text-slate-500">{new Date(row.createdAt).toLocaleString("en-IN")}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            positive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                          }`}
                        >
                          {positive ? <ArrowDownLeft className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
                          {row.type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">{row.item?.name || "—"}</p>
                        <p className="font-mono text-[11px] text-slate-500">{row.item?.barcode}</p>
                      </td>
                      <td className={`px-4 py-3 text-right font-extrabold ${positive ? "text-emerald-600" : "text-rose-600"}`}>
                        {positive ? `+${row.quantity}` : row.quantity} {unit}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-300">
                        {row.balanceAfter} {unit}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{row.performedBy?.name || "System"}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{row.note || "—"}</td>
                      {isAdmin ? (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteModal({
                                kind: "mov-one",
                                id: row.id,
                                title: "Delete movement record?",
                                desc: `Remove ${row.item?.name || "item"} (${row.type}) from stock history.`,
                              })
                            }
                            aria-label="Delete movement"
                            className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 7} className="px-4 py-10 text-center text-sm text-slate-400">
                      No material or stock movements match your filters.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </Panel>
        </>
      )}

      {returnTarget ? (
        <Modal
          title={`Return / Void · ${returnTarget.invoiceNumber}`}
          size="max-w-lg"
          onClose={() => setReturnTarget(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const items = (returnTarget.lines || [])
                .map((l) => {
                  const key = `${l.itemType}:${l.itemId}`;
                  const qty = Number(returnQuantities[key] || 0);
                  return qty > 0 ? { itemType: l.itemType, itemId: l.itemId, qty } : null;
                })
                .filter(Boolean);
              if (items.length === 0) {
                toast.error("Enter return quantity for at least one item");
                return;
              }
              voidMutation.mutate({
                id: returnTarget.id,
                payload: { reason: returnReason.trim() || "Customer return", items },
              });
            }}
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>Select items &amp; quantities to return (restores stock automatically).</span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  className="font-bold text-indigo-600 hover:underline"
                  onClick={() => {
                    const all = {};
                    for (const l of returnTarget.lines || []) {
                      const key = `${l.itemType}:${l.itemId}`;
                      all[key] = String(Math.max(0, Number(l.qty) - Number(l.returnedQty || 0)));
                    }
                    setReturnQuantities(all);
                  }}
                >
                  Return all
                </button>
                <button
                  type="button"
                  className="font-semibold text-slate-500 hover:underline"
                  onClick={() => setReturnQuantities({})}
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {(returnTarget.lines || []).map((l) => {
                const key = `${l.itemType}:${l.itemId}`;
                const returnedSoFar = Number(l.returnedQty || 0);
                const remaining = Math.max(0, Number(l.qty) - returnedSoFar);
                const currentVal = returnQuantities[key] ?? "0";
                const unitLabel = cleanUnit(l.unit);
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{l.name}</p>
                      <p className="text-xs text-slate-500">
                        Sold: {l.qty} {unitLabel}
                        {returnedSoFar > 0 ? ` · Returned: ${returnedSoFar} ${unitLabel}` : ""}
                        {" · "}
                        <span className="font-semibold text-amber-600">
                          Returnable: {remaining} {unitLabel}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        max={remaining}
                        step="any"
                        disabled={remaining <= 0}
                        className="form-field w-24 text-right font-bold"
                        value={currentVal}
                        onChange={(e) =>
                          setReturnQuantities((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        aria-label={`Return quantity for ${l.name}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <label className="block">
              <span className="form-label">Return / void reason</span>
              <input
                className="form-field"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Customer return / damaged / exchange"
                required
              />
            </label>

            <div className="flex items-center justify-between rounded-xl bg-indigo-50/70 px-3.5 py-2.5 text-xs dark:bg-indigo-950/40">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Estimated refund value</span>
              <span className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                {formatInr(
                  (returnTarget.lines || []).reduce((sum, l) => {
                    const key = `${l.itemType}:${l.itemId}`;
                    const q = Math.max(0, Number(returnQuantities[key] || 0));
                    return sum + (l.qty > 0 ? (l.lineTotal / l.qty) * q : 0);
                  }, 0),
                )}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <SecondaryButton onClick={() => setReturnTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton
                type="submit"
                className="from-rose-600 to-rose-500"
                disabled={voidMutation.isPending}
              >
                {voidMutation.isPending ? "Processing..." : "Confirm Return / Void"}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {deleteModal ? (
        <Modal title={deleteModal.title} onClose={() => setDeleteModal(null)}>
          <p className="text-sm text-slate-600 dark:text-slate-300">{deleteModal.desc}</p>
          <div className="mt-5 flex justify-end gap-2">
            <SecondaryButton onClick={() => setDeleteModal(null)}>Cancel</SecondaryButton>
            <PrimaryButton
              className="from-rose-600 to-rose-500"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleteModal)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
            </PrimaryButton>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
