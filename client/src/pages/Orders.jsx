import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CheckCircle2, Kanban, List, Plus, Barcode, ShoppingCart, Truck, UserCheck, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { BarcodeLabelModal } from "../components/BarcodeLabelModal.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { cleanUnit, formatInr } from "../utils/sound.js";

const COLUMNS = ["Open", "In Production", "Completed", "Dispatched", "Cancelled"];

const CUST_BADGE = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  partial: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
};

export default function Orders() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [view, setView] = useState("kanban");
  const [showCreate, setShowCreate] = useState(false);
  const [yantraId, setYantraId] = useState("");
  const [quantity, setQuantity] = useState("50");
  const [customer, setCustomer] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [qrTarget, setQrTarget] = useState(null);

  const ordersQuery = useQuery({ queryKey: ["orders"], queryFn: () => api.orders.list({ limit: 100 }) });
  const yantrasQuery = useQuery({ queryKey: ["yantras"], queryFn: () => api.yantras.list({ limit: 100 }) });
  const customerOrdersQuery = useQuery({
    queryKey: ["customer-orders", "production-view"],
    queryFn: () => api.customerOrders.list({ limit: 25 }),
  });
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

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => api.orders.changeStatus(id, status),
    onSuccess: (res) => {
      toast.success(`${res.order.orderNumber} marked ${res.order.status}`);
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

  const yantras = yantrasQuery.data?.items || [];
  const activeYantra = yantras.find((y) => y.id === (yantraId || yantras[0]?.id));
  const customerList = customersQuery.data?.items || [];
  const selectedCustomerObj = customerList.find((c) => c.id === selectedCustomerId) || null;
  const customerOrders = customerOrdersQuery.data?.items || [];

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
            {isStaff ? (
              <PrimaryButton
                onClick={() => {
                  setYantraId(yantras[0]?.id || "");
                  setSelectedCustomerId("");
                  setCustomer("");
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
              <Panel key={col} className="flex flex-col p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">{col}</h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {colOrders.length}
                  </span>
                </div>
                <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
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
                        <button
                          type="button"
                          onClick={() =>
                            setQrTarget({
                              itemType: "order",
                              id: order.id,
                              code: order.orderNumber,
                              barcode: order.barcode || order.orderNumber,
                              name: order.yantra?.name || order.orderNumber,
                              spec: `${order.quantity} units · ${order.customer}`,
                              price: 0,
                            })
                          }
                          aria-label={`Barcode label for ${order.orderNumber}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Barcode className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {order.quantity} units · {order.customer}
                      </p>
                      {order.status === "Completed" ? (
                        <div className="mt-3 space-y-1.5">
                          {isStaff ? (
                            <PrimaryButton
                              className="min-h-[30px] w-full px-2.5 py-1 text-xs"
                              disabled={statusMutation.isPending}
                              onClick={() => statusMutation.mutate({ id: order.id, status: "Dispatched" })}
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
                            Dispatched (Ready to Deliver)
                          </span>
                        </div>
                      ) : null}
                      {isStaff && (order.status === "Open" || order.status === "In Production") ? (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {order.status === "Open" ? (
                            <SecondaryButton
                              className="min-h-[30px] px-2.5 py-1 text-xs"
                              onClick={() => statusMutation.mutate({ id: order.id, status: "In Production" })}
                            >
                              Start
                            </SecondaryButton>
                          ) : null}
                          <PrimaryButton
                            className="min-h-[30px] px-2.5 py-1 text-xs"
                            onClick={() => statusMutation.mutate({ id: order.id, status: "Completed" })}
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
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">QR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">{o.orderNumber}</td>
                  <td className="px-4 py-3 font-semibold">{o.yantra?.name}</td>
                  <td className="px-4 py-3 text-right font-bold">{o.quantity}</td>
                  <td className="px-4 py-3 text-slate-500">{o.customer}</td>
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
                          spec: `${o.quantity} units · ${o.customer}`,
                          price: 0,
                        })
                      }
                      className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                    >
                      <Barcode className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Customer Orders (From Customer Side)
            </h2>
            <p className="text-xs text-slate-500">
              All orders placed by customers with customer details and pending quantities.
            </p>
          </div>
          <Link to="/customer-orders" className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400">
            Manage all customer orders →
          </Link>
        </div>
        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {customerOrders.map((co) => (
            <div key={co.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-extrabold text-indigo-600 dark:text-indigo-400">{co.orderNo}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold capitalize ${CUST_BADGE[co.status] || ""}`}>
                    {co.status}
                  </span>
                  <span className="text-slate-400">{new Date(co.createdAt).toLocaleDateString("en-IN")}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
                  <UserCheck className="h-3.5 w-3.5 text-sky-500" />
                  {co.customer ? (
                    <Link to={`/customers/${co.customer.id}`} className="font-bold hover:text-indigo-600 hover:underline">
                      {co.customer.name}
                    </Link>
                  ) : (
                    <span className="font-bold">Customer</span>
                  )}
                  {co.customer?.phone ? <span className="text-slate-500">· {co.customer.phone}</span> : null}
                  <span className="font-bold text-slate-900 dark:text-white">· {formatInr(co.totalAmount)}</span>
                </div>
                <div className="flex flex-wrap gap-2 text-slate-500">
                  {co.items.map((it) => (
                    <span key={it.id} className="rounded-lg bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                      <strong className="text-slate-800 dark:text-slate-200">{it.name}</strong>: {it.deliveredQty}/{it.orderedQty}{" "}
                      {cleanUnit(it.unit)}
                      {it.pendingQty > 0 ? <span className="ml-1 font-bold text-amber-600">({it.pendingQty} pending)</span> : null}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
          {customerOrders.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No customer orders recorded yet.</p>
          ) : null}
        </div>
      </Panel>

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
                      {y.name} ({y.code})
                    </option>
                  ))}
                </select>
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
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedCustomerId(cid);
                    const found = customerList.find((c) => c.id === cid);
                    if (found) {
                      setCustomer(`${found.name}${found.phone ? ` (${found.phone})` : ""}`);
                    }
                  }}
                >
                  <option value="">-- Custom / Walk-in reference --</option>
                  {customerList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {selectedCustomerObj ? (
                <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-3 text-xs text-slate-700 sm:col-span-2 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-slate-300">
                  <p className="font-bold text-indigo-700 dark:text-indigo-300">{selectedCustomerObj.name}</p>
                  <p>
                    {[selectedCustomerObj.phone, selectedCustomerObj.email, selectedCustomerObj.address].filter(Boolean).join(" · ") ||
                      "No extra contact details"}
                  </p>
                </div>
              ) : null}
              <label className="block sm:col-span-2">
                <span className="form-label">Customer / order reference</span>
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
