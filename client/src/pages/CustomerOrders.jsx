import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Download, Factory, MapPin, Pencil, Plus, Printer, Search, Trash2, Truck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { CustomerOrderModal } from "../components/CustomerOrderModal.jsx";
import { DeliverOrderModal } from "../components/DeliverOrderModal.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { ShippingLabelModal } from "../components/ShippingLabelModal.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { handleCustomerReceiptPdf } from "../utils/receiptPdf.js";
import { cleanUnit, formatInr } from "../utils/sound.js";

const BADGE_STYLE = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  partial: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
};

export default function CustomerOrders() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [customerFilter, setCustomerFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [deliverTarget, setDeliverTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editItems, setEditItems] = useState([]);
  const [editNotes, setEditNotes] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [labelTarget, setLabelTarget] = useState(null);

  const customersQuery = useQuery({
    queryKey: ["customers", "filter-dropdown"],
    queryFn: () => api.customers.list({ limit: 100 }),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ["customer-orders", q, status, customerFilter, from, to],
    queryFn: () =>
      api.customerOrders.list({
        q: q.trim(),
        status: status || undefined,
        customer: customerFilter || undefined,
        from: from || undefined,
        to: to || undefined,
        limit: 50,
      }),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    queryClient.invalidateQueries({ queryKey: ["customer-detail"] });
    queryClient.invalidateQueries({ queryKey: ["customer-analytics"] });
  };

  const editMutation = useMutation({
    mutationFn: ({ id, payload }) => api.customerOrders.update(id, payload),
    onSuccess: (res) => {
      toast.success(`Updated ${res.order.orderNo}`);
      invalidateAll();
      setEditTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.customerOrders.remove(id),
    onSuccess: (res) => {
      toast.success(res?.message || "Order updated");
      invalidateAll();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const produceMutation = useMutation({
    mutationFn: (ord) => api.customerOrders.produce(ord.id),
    onSuccess: (res) => {
      const nums = res.productionOrderNos || [];
      toast.success(`Sent to Production (Open): ${nums.join(", ")}`);
      invalidateAll();
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate("/orders");
    },
    onError: (err) => toast.error(err.message),
  });

  const openEdit = (ord) => {
    setEditTarget(ord);
    setEditNotes(ord.notes || "");
    setEditItems(
      ord.items.map((it) => ({
        _id: it.id,
        itemType: it.itemType || "Material",
        material: it.material || undefined,
        yantra: it.yantra || undefined,
        name: it.name,
        unit: cleanUnit(it.unit),
        deliveredQty: it.deliveredQty,
        orderedQty: String(it.orderedQty),
        rate: String(it.rate),
      })),
    );
  };

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const orders = data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Fulfillment & Partial Delivery"
        title="Customer Orders"
        description="Track customer orders, record partial or full deliveries, and keep material stock in sync automatically."
        action={
          <PrimaryButton onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            Create order
          </PrimaryButton>
        }
      />

      <Panel className="overflow-hidden">
        <div className="grid gap-3 border-b border-slate-200/70 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search ORD-xxxxxx or customer..."
              className="form-field pl-10"
            />
          </label>
          <select className="form-field" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select className="form-field" value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)} aria-label="Customer filter">
            <option value="">All customers</option>
            {(customersQuery.data?.items || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input type="date" className="form-field" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <input type="date" className="form-field" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Order #</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Items Summary</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {orders.map((ord) => {
                const canDeliver = ord.status === "pending" || ord.status === "partial";
                const canEdit = ord.status === "pending" || ord.status === "partial";
                return (
                  <tr key={ord.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3">
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{ord.orderNo}</span>
                      <p className="text-[11px] text-slate-400">{new Date(ord.createdAt).toLocaleDateString("en-IN")}</p>
                    </td>
                    <td className="px-4 py-3">
                      {ord.customer ? (
                        <Link to={`/customers/${ord.customer.id}`} className="font-bold text-slate-900 hover:text-indigo-600 dark:text-white">
                          {ord.customer.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="space-y-0.5">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold">{it.name}:</span>
                            <span>
                              {it.deliveredQty}/{it.orderedQty} {cleanUnit(it.unit)}
                            </span>
                            {it.pendingQty > 0 ? (
                              <span className="font-bold text-amber-600">({it.pendingQty} pending)</span>
                            ) : null}
                            {it.pendingQty > 0 && it.prodStatus === "Dispatched" ? (
                              <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                                Dispatched
                              </span>
                            ) : it.pendingQty > 0 && it.prodStatus ? (
                              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                In Prod
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${BADGE_STYLE[ord.status] || ""}`}>
                        {ord.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold">{formatInr(ord.totalAmount)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {ord.status !== "cancelled" && (ord.customerId || ord.customer?.id) ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleCustomerReceiptPdf({
                                  customerId: ord.customerId || ord.customer?.id,
                                  customerName: ord.customer?.name,
                                  orderId: ord.id,
                                  orderNo: ord.orderNo,
                                  mode: "download",
                                })
                                  .then(() => toast.success(`Downloaded ${ord.orderNo} receipt`))
                                  .catch((err) => toast.error(err.message))
                              }
                              aria-label={`Download ${ord.orderNo} receipt`}
                              title="Download order receipt PDF"
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCustomerReceiptPdf({
                                  customerId: ord.customerId || ord.customer?.id,
                                  customerName: ord.customer?.name,
                                  orderId: ord.id,
                                  orderNo: ord.orderNo,
                                  mode: "print",
                                }).catch((err) => toast.error(err.message))
                              }
                              aria-label={`Print ${ord.orderNo} receipt`}
                              title="Print order receipt"
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setLabelTarget(ord)}
                              aria-label={`Shipping label for ${ord.orderNo}`}
                              title="Print Shipping Label (Flipkart / Amazon style)"
                              className="rounded-xl border border-slate-200 p-2 text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400"
                            >
                              <MapPin className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : null}
                        {canDeliver && (ord.items || []).some((it) => (it.pendingQty ?? 0) > 0 && it.yantra) ? (
                          ord.productionSentAt ? (
                            ord.productionDispatchedAt ? (
                              <span className="rounded-xl bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                                Ready (Dispatched)
                              </span>
                            ) : (
                              <Link
                                to="/orders"
                                className="rounded-xl bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 hover:underline dark:bg-indigo-950/60 dark:text-indigo-300"
                                title={`Sent to Production: ${(ord.productionOrderNos || []).join(", ")}`}
                              >
                                In Production
                              </Link>
                            )
                          ) : (
                            <SecondaryButton
                              className="min-h-[34px] px-2.5 py-1 text-xs"
                              disabled={produceMutation.isPending}
                              onClick={() => produceMutation.mutate(ord)}
                              title="Confirm and send pending quantity to Production Orders (Open)"
                            >
                              <Factory className="h-3.5 w-3.5" />
                              + Produce
                            </SecondaryButton>
                          )
                        ) : null}
                        {canDeliver && (!ord.productionSentAt || ord.productionDispatchedAt) ? (
                          <PrimaryButton className="min-h-[34px] px-3 py-1 text-xs" onClick={() => setDeliverTarget(ord)}>
                            <Truck className="h-3.5 w-3.5" />
                            Deliver
                          </PrimaryButton>
                        ) : null}
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => openEdit(ord)}
                            aria-label={`Edit ${ord.orderNo}`}
                            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        {ord.status !== "cancelled" ? (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ord)}
                            aria-label={`Delete or cancel ${ord.orderNo}`}
                            className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                    No customer orders match your filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>

      {showCreate ? <CustomerOrderModal onClose={() => setShowCreate(false)} /> : null}
      {deliverTarget ? <DeliverOrderModal order={deliverTarget} onClose={() => setDeliverTarget(null)} /> : null}

      {editTarget ? (
        <Modal title={`Edit ${editTarget.orderNo}`} description="Ordered qty cannot be less than already delivered qty." onClose={() => setEditTarget(null)} size="max-w-2xl">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              for (const it of editItems) {
                if (Number(it.orderedQty) < it.deliveredQty) {
                  toast.error(`${it.name}: ordered qty cannot be less than delivered (${it.deliveredQty})`);
                  return;
                }
              }
              editMutation.mutate({
                id: editTarget.id,
                payload: {
                  notes: editNotes.trim(),
                  items: editItems.map((it) => ({
                    _id: it._id,
                    itemType: it.itemType,
                    ...(it.material ? { material: it.material } : {}),
                    ...(it.yantra ? { yantra: it.yantra } : {}),
                    orderedQty: Number(it.orderedQty),
                    rate: Number(it.rate) || 0,
                  })),
                },
              });
            }}
          >
            <div className="space-y-2.5">
              {editItems.map((it, idx) => (
                <div key={it._id} className="grid gap-2 rounded-2xl border border-slate-200/80 p-3 sm:grid-cols-[1fr_110px_110px_auto] dark:border-slate-800">
                  <div>
                    <p className="text-sm font-bold">{it.name}</p>
                    <p className="text-xs text-slate-500">
                      Delivered: {it.deliveredQty} {it.unit}
                    </p>
                  </div>
                  <label>
                    <span className="text-[11px] text-slate-500">Ordered ({it.unit})</span>
                    <input
                      type="number"
                      min={Math.max(0.0001, it.deliveredQty)}
                      step="any"
                      className="form-field text-xs"
                      value={it.orderedQty}
                      onChange={(e) =>
                        setEditItems((prev) => prev.map((x, i) => (i === idx ? { ...x, orderedQty: e.target.value } : x)))
                      }
                      required
                    />
                  </label>
                  <label>
                    <span className="text-[11px] text-slate-500">Rate (INR)</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-field text-xs"
                      value={it.rate}
                      onChange={(e) =>
                        setEditItems((prev) => prev.map((x, i) => (i === idx ? { ...x, rate: e.target.value } : x)))
                      }
                      required
                    />
                  </label>
                  <button
                    type="button"
                    disabled={editItems.length === 1 || it.deliveredQty > 0}
                    onClick={() => setEditItems((prev) => prev.filter((_, i) => i !== idx))}
                    title={it.deliveredQty > 0 ? "Cannot remove item with deliveries" : "Remove item"}
                    className="self-end rounded-xl border border-slate-200 p-2 text-rose-600 disabled:opacity-40 dark:border-slate-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <label className="block">
              <span className="form-label">Notes</span>
              <input className="form-field" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </label>

            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setEditTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={editMutation.isPending}>
                Save Order
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal title={`Remove ${deleteTarget.orderNo}?`} onClose={() => setDeleteTarget(null)}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            If any items have already been delivered, this order will be marked <strong>cancelled</strong> and its delivery history will remain intact. Otherwise, it will be deleted permanently.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <SecondaryButton onClick={() => setDeleteTarget(null)}>Back</SecondaryButton>
            <PrimaryButton
              className="from-rose-600 to-rose-500"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
            >
              Confirm
            </PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {labelTarget ? (
        <ShippingLabelModal customer={labelTarget.customer} order={labelTarget} onClose={() => setLabelTarget(null)} />
      ) : null}
    </div>
  );
}
