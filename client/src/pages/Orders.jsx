import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CheckCircle2, Kanban, List, Plus, Barcode, ShoppingCart, Trash2, Truck, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { BarcodeLabelModal } from "../components/BarcodeLabelModal.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { hasTabAccess } from "../config/permissions.js";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { cleanUnit } from "../utils/sound.js";

const COLUMNS = ["Open", "In Production", "Completed", "Dispatched", "Cancelled"];

const STEP_LABELS = { "In Production": "Start", Completed: "Complete", Dispatched: "Dispatch" };

const HISTORY_COLUMNS = ["Dispatched", "Cancelled"];

const NEW_CUSTOMER = "new";

/** Finished stock on hand, shown before an item goes into production. */
function StockBadge({ stock }) {
  const style =
    stock > 0
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : "bg-rose-500/15 text-rose-700 dark:text-rose-300";
  return (
    <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${style}`}>
      {stock > 0 ? `Available in stock: ${stock} pcs` : "Out of stock"}
    </span>
  );
}

export default function Orders() {
  const { user, isAdmin, isStaff } = useAuth();
  const canCreate = hasTabAccess(user, "orders_create");
  const queryClient = useQueryClient();
  const [view, setView] = useState("kanban");
  const [showCreate, setShowCreate] = useState(false);
  const [yantraId, setYantraId] = useState("");
  const [quantity, setQuantity] = useState("50");
  const [customer, setCustomer] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [qrTarget, setQrTarget] = useState(null);
  const [step, setStep] = useState(null);
  const [clearTarget, setClearTarget] = useState(null);

  const ordersQuery = useQuery({ queryKey: ["orders"], queryFn: () => api.orders.list({ limit: 100 }) });
  const yantrasQuery = useQuery({ queryKey: ["yantras"], queryFn: () => api.yantras.list({ limit: 100 }) });
  const customersQuery = useQuery({
    queryKey: ["customers", "production-dropdown"],
    queryFn: () => api.customers.list({ limit: 100 }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["yantras"] });
    queryClient.invalidateQueries({ queryKey: ["materials"] });
    queryClient.invalidateQueries({ queryKey: ["alerts"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["movements"] });
    queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    queryClient.invalidateQueries({ queryKey: ["customer-detail"] });
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    queryClient.invalidateQueries({ queryKey: ["customer-analytics"] });
  };

  const createMutation = useMutation({
    mutationFn: (payload) => api.orders.create(payload),
    onSuccess: (res) => {
      toast.success(`Created ${res.order.orderNumber}`);
      invalidate();
      setShowCreate(false);
      setCustomer("");
    },
    onError: (err) => toast.error(err.message),
  });

  const clearMutation = useMutation({
    mutationFn: ({ order, status }) => (order ? api.orders.clearHistory(order.id) : api.orders.clearHistoryBulk(status)),
    onSuccess: (res) => {
      toast.success(res.message);
      invalidate();
      setClearTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status, quantity: qty }) => api.orders.changeStatus(id, status, qty),
    onSuccess: (res) => {
      toast.success(`${res.order.orderNumber}: ${res.order.quantity} units marked ${res.order.status}`);
      setStep(null);
      invalidate();
      if (res.order.status === "Completed" && res.order.yantra) {
        const y = yantras.find((item) => item.id === res.order.yantraId) || res.order.yantra;
        setQrTarget({
          itemType: "Yantra",
          id: y.id,
          code: y.code,
          barcode: y.barcode,
          name: y.name,
          spec: y.size || `Produced ${res.order.quantity} pcs`,
          price: y.sellingPrice ?? 0,
        });
      }
    },
    onError: (err) => toast.error(err.message),
  });

  // Asks how many units move on, unless there is only one.
  const openStep = (order, status) => {
    if (order.quantity > 1) setStep({ order, status, qty: String(order.quantity) });
    else statusMutation.mutate({ id: order.id, status });
  };

  const yantras = yantrasQuery.data?.items || [];
  const activeYantra = yantras.find((y) => y.id === (yantraId || yantras[0]?.id));
  const customerList = customersQuery.data?.items || [];

  if (ordersQuery.isLoading || yantrasQuery.isLoading) return <PageSkeleton />;

  const orders = ordersQuery.data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Production planning"
        title="Yantra orders"
        description="Completing an order consumes its BOM stock atomically and blocks if any material is short."
        action={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setView("kanban")}
                aria-label="Kanban view"
                className={`rounded-lg p-2 ${view === "kanban" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
              >
                <Kanban className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setView("table")}
                aria-label="Table view"
                className={`rounded-lg p-2 ${view === "table" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
            {canCreate ? (
              <PrimaryButton
                onClick={() => {
                  setYantraId(yantras[0]?.id || "");
                  setSelectedCustomerId("");
                  setCustomer("");
                  setNewName("");
                  setNewPhone("");
                  setShowCreate(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Create order
              </PrimaryButton>
            ) : null}
          </div>
        }
      />

      {view === "kanban" ? (
        <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {COLUMNS.map((col) => {
            const colOrders = orders.filter((o) => o.status === col);
            return (
              <Panel key={col} className="flex h-[540px] flex-col p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">{col}</h2>
                  <div className="flex items-center gap-2">
                  {isAdmin && HISTORY_COLUMNS.includes(col) && colOrders.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setClearTarget({ status: col })}
                      className="text-xs font-bold text-rose-600 hover:underline dark:text-rose-400"
                    >
                      Clear all
                    </button>
                  ) : null}
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {colOrders.length}
                  </span>
                  </div>
                </div>
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                  {colOrders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-slate-200/70 bg-white/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                            {order.orderNumber}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{order.yantra?.name}</h3>
                        </div>
                        <div className="flex shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setQrTarget({
                              itemType: "order",
                              id: order.id,
                              code: order.orderNumber,
                              barcode: order.barcode || order.orderNumber,
                              name: order.yantra?.name || order.orderNumber,
                              spec: `${order.quantity} units`,
                              price: 0,
                            })
                          }
                          aria-label={`Barcode label for ${order.orderNumber}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Barcode className="h-4 w-4" />
                        </button>
                          {isAdmin && HISTORY_COLUMNS.includes(order.status) ? (
                            <button
                              type="button"
                              onClick={() => setClearTarget({ order: order })}
                              aria-label={`Clear ${order.orderNumber} from history`}
                              title="Clear from history"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {order.quantity} units{order.customerOrder ? ` · ${order.customerOrder.orderNo}` : ""}
                      </p>
                      {order.status === "Completed" ? (
                        <div className="mt-3 space-y-1.5">
                          {isStaff ? (
                            <PrimaryButton
                              className="min-h-[30px] w-full px-2.5 py-1 text-xs"
                              disabled={statusMutation.isPending}
                              onClick={() => openStep(order, "Dispatched")}
                            >
                              <Truck className="h-3.5 w-3.5" />
                              Mark Dispatched
                            </PrimaryButton>
                          ) : null}
                          <Link to={`/pos?order=${encodeURIComponent(order.orderNumber)}`} className="block">
                            <SecondaryButton className="min-h-[30px] w-full px-2.5 py-1 text-xs">
                              <ShoppingCart className="h-3.5 w-3.5" />
                              POS Billing
                            </SecondaryButton>
                          </Link>
                        </div>
                      ) : order.status === "Dispatched" ? (
                        <div className="mt-3">
                          <span className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-violet-500/15 px-2.5 py-1.5 text-xs font-bold text-violet-700 dark:text-violet-300">
                            <Truck className="h-3.5 w-3.5" />
                            Dispatched in Production
                          </span>
                        </div>
                      ) : null}
                      {isStaff && (order.status === "Open" || order.status === "In Production") ? (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {order.status === "Open" ? (
                            <SecondaryButton
                              className="min-h-[30px] px-2.5 py-1 text-xs"
                              onClick={() => openStep(order, "In Production")}
                            >
                              Start
                            </SecondaryButton>
                          ) : null}
                          <PrimaryButton
                            className="min-h-[30px] px-2.5 py-1 text-xs"
                            onClick={() => openStep(order, "Completed")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete
                          </PrimaryButton>
                          <button
                            type="button"
                            onClick={() => statusMutation.mutate({ id: order.id, status: "Cancelled" })}
                            aria-label={`Cancel ${order.orderNumber}`}
                            className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  {colOrders.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">No orders</p>
                  ) : null}
                </div>
              </Panel>
            );
          })}
        </div>
      ) : (
        <Panel className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Yantra</th>
                <th className="px-4 py-3 text-right font-semibold">Qty</th>
                <th className="px-4 py-3 font-semibold">Customer order #</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">{o.orderNumber}</td>
                  <td className="px-4 py-3 font-semibold">{o.yantra?.name}</td>
                  <td className="px-4 py-3 text-right font-bold">{o.quantity}</td>
                  <td className="px-4 py-3 text-slate-500">{o.customerOrder?.orderNo || "—"}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold dark:bg-slate-800">
                      {o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setQrTarget({
                          itemType: "order",
                          id: o.id,
                          code: o.orderNumber,
                          barcode: o.barcode || o.orderNumber,
                          name: o.yantra?.name || o.orderNumber,
                          spec: `${o.quantity} units`,
                          price: 0,
                        })
                      }
                      className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                    >
                      <Barcode className="h-4 w-4" />
                    </button>
                    {isAdmin && HISTORY_COLUMNS.includes(o.status) ? (
                      <button
                        type="button"
                        onClick={() => setClearTarget({ order: o })}
                        aria-label={`Clear ${o.orderNumber} from history`}
                        title="Clear from history"
                        className="ml-1.5 rounded-xl border border-slate-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-slate-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {clearTarget ? (
        <Modal
          title={clearTarget.order ? `Clear ${clearTarget.order.orderNumber}?` : `Clear all ${clearTarget.status.toLowerCase()} orders?`}
          onClose={() => setClearTarget(null)}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {clearTarget.order ? "This order" : `Every ${clearTarget.status.toLowerCase()} order`} will be removed from the production
            page. This cannot be undone here. Stock and customer orders do not change.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <SecondaryButton onClick={() => setClearTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton
              className="from-rose-600 to-rose-500"
              disabled={clearMutation.isPending}
              onClick={() => clearMutation.mutate(clearTarget)}
            >
              {clearMutation.isPending ? "Clearing..." : "Clear history"}
            </PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {step ? (
        <Modal
          title={`${STEP_LABELS[step.status]} ${step.order.orderNumber}`}
          description={`${step.order.yantra?.name || "Order"} · ${step.order.quantity} units in this order`}
          onClose={() => setStep(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              statusMutation.mutate({ id: step.order.id, status: step.status, quantity: Number(step.qty) });
            }}
          >
            <label className="block">
              <span className="form-label">How many units to {STEP_LABELS[step.status].toLowerCase()}?</span>
              <input
                type="number"
                min="1"
                max={step.order.quantity}
                step="1"
                autoFocus
                required
                className="form-field"
                value={step.qty}
                onChange={(e) => setStep({ ...step, qty: e.target.value })}
              />
            </label>
            {Number(step.qty) > 0 && Number(step.qty) < step.order.quantity ? (
              <p className="text-xs text-slate-500">
                {step.qty} units move to {step.status}. The other {step.order.quantity - Number(step.qty)} stay in {step.order.status}.
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setStep(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={statusMutation.isPending}>
                {statusMutation.isPending ? "Saving..." : STEP_LABELS[step.status]}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {showCreate ? (
        <Modal
          title="Create production order"
          description="Live BOM requirement preview against current stock."
          onClose={() => setShowCreate(false)}
          size="max-w-2xl"
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({
                yantraId: activeYantra?.id,
                quantity: Number(quantity),
                customer: customer.trim() || "Walk-in customer",
                ...(selectedCustomerId === NEW_CUSTOMER
                  ? { newCustomer: { name: newName.trim(), phone: newPhone.trim() } }
                  : selectedCustomerId
                    ? { customerId: selectedCustomerId }
                    : {}),
              });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="form-label">Yantra design</span>
                <select
                  className="form-field"
                  value={activeYantra?.id || ""}
                  onChange={(e) => setYantraId(e.target.value)}
                >
                  {yantras.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name} ({y.code}) · {y.stock ?? 0} pcs in stock
                    </option>
                  ))}
                </select>
                {activeYantra ? <StockBadge stock={activeYantra.stock ?? 0} /> : null}
              </label>
              <label className="block">
                <span className="form-label">Order quantity</span>
                <input
                  type="number"
                  min="1"
                  className="form-field"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="form-label">Select Customer (optional)</span>
                <select
                  className="form-field"
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                >
                  <option value="">-- No customer (stock / batch) --</option>
                  <option value={NEW_CUSTOMER}>+ New / walk-in customer</option>
                  {customerList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {selectedCustomerId === NEW_CUSTOMER ? (
                <>
                  <label className="block">
                    <span className="form-label">New customer name</span>
                    <input className="form-field" maxLength={120} value={newName} onChange={(e) => setNewName(e.target.value)} required />
                  </label>
                  <label className="block">
                    <span className="form-label">Phone (optional)</span>
                    <input className="form-field" maxLength={24} value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+91 ..." />
                  </label>
                </>
              ) : null}
              <label className="block sm:col-span-2">
                <span className="form-label">{selectedCustomerId ? "Order notes (optional)" : "Order reference (optional)"}</span>
                <input
                  className="form-field"
                  value={customer}
                  onChange={(e) => setCustomer(e.target.value)}
                  placeholder="Temple Trust / Batch name"
                />
              </label>
            </div>

            {activeYantra ? (
              <div className="rounded-2xl border border-slate-200/70 p-3 dark:border-slate-800">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">BOM Preview</p>
                <div className="space-y-1.5 text-xs">
                  {activeYantra.materials.map((m) => {
                    const req = m.quantity * (Number(quantity) || 0);
                    const short = req > m.stock;
                    return (
                      <div key={m.materialId} className="flex items-center justify-between">
                        <span className="font-semibold">{m.name}</span>
                        <span className={short ? "font-bold text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}>
                          Need {req} {cleanUnit(m.unit)} (In stock: {m.stock})
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setShowCreate(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Creating..." : "Save order"}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {qrTarget ? <BarcodeLabelModal {...qrTarget} onClose={() => setQrTarget(null)} /> : null}
    </div>
  );
}
