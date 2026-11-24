import { Fragment, useMemo, useState } from "react";
import Modal from "../components/Modal";
import PageHeader, {
  Panel,
  PrimaryButton,
  StatusBadge,
} from "../components/PageHeader";
import { useInventory } from "../context/useInventory";
import {
  formatQuantity,
  getNextId,
  getOrderRequirements,
  getPlannedDemand,
} from "../data/inventory";

function OrderForm({ inventory, onClose, onSave }) {
  const [yantraId, setYantraId] = useState(inventory.yantras[0]?.id ?? "");
  const [quantity, setQuantity] = useState("100");
  const [customer, setCustomer] = useState("");
  const [error, setError] = useState("");
  const orderPreview = useMemo(() => {
    if (!yantraId || Number(quantity) <= 0) return [];
    return getOrderRequirements(
      { yantraId, quantity: Number(quantity) },
      inventory.yantras,
      inventory.materials,
    );
  }, [inventory.materials, inventory.yantras, quantity, yantraId]);
  const existingDemand = getPlannedDemand(
    inventory.orders,
    inventory.yantras,
  );
  const shortages = orderPreview.filter(
    (item) =>
      (existingDemand[item.materialId] ?? 0) + item.required > item.available,
  );

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!yantraId || Number(quantity) <= 0) {
      setError("Choose a yantra and enter an order quantity greater than zero.");
      return;
    }

    onSave({
      yantraId,
      quantity: Number(quantity),
      customer: customer.trim() || "Walk-in customer",
      createdAt: new Date().toISOString().slice(0, 10),
      status: "Open",
    });
  };

  return (
    <Modal
      description="Choose a yantra and order quantity. The bill of materials updates automatically."
      onClose={onClose}
      size="max-w-3xl"
      title="Create production order"
    >
      {inventory.yantras.length ? (
        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="form-label">Yantra design</span>
              <select
                className="form-field"
                onChange={(event) => setYantraId(event.target.value)}
                required
                value={yantraId}
              >
                {inventory.yantras.map((yantra) => (
                  <option key={yantra.id} value={yantra.id}>
                    {yantra.id} · {yantra.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="form-label">Order quantity</span>
              <input
                autoFocus
                className="form-field"
                min="1"
                onChange={(event) => setQuantity(event.target.value)}
                required
                step="1"
                type="number"
                value={quantity}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="form-label">Customer / order reference</span>
              <input
                className="form-field"
                onChange={(event) => setCustomer(event.target.value)}
                placeholder="e.g. Vasu retail order"
                value={customer}
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Required materials
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Formula: per-yantra BOM × {formatQuantity(Number(quantity) || 0)} units, including existing planned demand
                </p>
              </div>
              {shortages.length ? (
                <StatusBadge tone="danger">{shortages.length} shortages</StatusBadge>
              ) : (
                <StatusBadge tone="success">Stock covers this order</StatusBadge>
              )}
            </div>
            <div className="max-h-64 overflow-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Material</th>
                    <th className="px-4 py-2.5">Required</th>
                    <th className="px-4 py-2.5">Available</th>
                    <th className="px-4 py-2.5 text-right">Shortage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orderPreview.map((item) => {
                    const shortage = Math.max(
                      0,
                      (existingDemand[item.materialId] ?? 0) +
                        item.required -
                        item.available,
                    );

                    return (
                    <tr key={item.materialId}>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-800">{item.name}</span>
                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {item.materialId}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {formatQuantity(item.required)} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatQuantity(item.available)} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {shortage ? (
                          <span className="font-semibold text-rose-700">
                            {formatQuantity(shortage)} {item.unit}
                          </span>
                        ) : (
                          <span className="text-emerald-700">—</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                  {!orderPreview.length && (
                    <tr>
                      <td className="px-4 py-6 text-center text-slate-500" colSpan="4">
                        Add materials to this yantra&apos;s BOM first.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {shortages.length > 0 && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
              You can save the order plan, but production must wait until the listed shortages are received.
            </p>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <PrimaryButton type="submit">Save order plan</PrimaryButton>
          </div>
        </form>
      ) : (
        <div className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          Create a yantra design with a bill of materials before placing an order.
        </div>
      )}
    </Modal>
  );
}

function Orders() {
  const { inventory, setInventory } = useInventory();
  const [showForm, setShowForm] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [notice, setNotice] = useState("");
  const plannedDemand = getPlannedDemand(inventory.orders, inventory.yantras);
  const activeOrders = inventory.orders.filter(
    (order) => order.status !== "Completed" && order.status !== "Cancelled",
  );
  const canProduceAll = inventory.materials.every(
    (material) => material.stock >= (plannedDemand[material.id] ?? 0),
  );

  const saveOrder = (orderData) => {
    const order = { ...orderData, id: getNextId(inventory.orders, "ORD") };
    setInventory((current) => ({
      ...current,
      orders: [order, ...current.orders],
    }));
    setShowForm(false);
    setNotice(`${order.id} saved. Material requirements and alerts have been updated.`);
  };

  const updateOrderStatus = (orderId, status) => {
    if (status === "Completed" && !canProduceAll) {
      setNotice("Restock the planned material shortages before completing production.");
      return;
    }

    setInventory((current) => {
      const order = current.orders.find((item) => item.id === orderId);
      if (!order) return current;

      const yantra = current.yantras.find((item) => item.id === order.yantraId);
      const materialUse = yantra?.materials ?? [];

      return {
        ...current,
        materials:
          status === "Completed"
            ? current.materials.map((material) => {
                const component = materialUse.find(
                  (item) => item.materialId === material.id,
                );
                return component
                  ? {
                      ...material,
                      stock: Math.max(
                        0,
                        material.stock - component.quantity * order.quantity,
                      ),
                    }
                  : material;
              })
            : current.materials,
        orders: current.orders.map((item) =>
          item.id === orderId ? { ...item, status } : item,
        ),
      };
    });
    setNotice(`${orderId} marked ${status.toLowerCase()}.`);
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader
        action={
          <PrimaryButton onClick={() => setShowForm(true)}>
            + Create order
          </PrimaryButton>
        }
        description="Plan customer demand and calculate the material quantities needed before production starts."
        eyebrow="Production planning"
        title="Yantra orders"
      />

      {notice && (
        <div
          className="mb-5 flex items-start justify-between gap-4 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-xs leading-5 text-indigo-900"
          role="status"
        >
          <p>{notice}</p>
          <button
            aria-label="Dismiss message"
            className="shrink-0 text-indigo-500 hover:text-indigo-900"
            onClick={() => setNotice("")}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Panel className="p-4">
          <p className="text-xs font-medium text-slate-500">Open production plans</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">{activeOrders.length}</p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-slate-500">Units to produce</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">
            {formatQuantity(activeOrders.reduce((sum, order) => sum + order.quantity, 0))}
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-slate-500">Production readiness</p>
          <p className={`mt-2 text-sm font-bold ${canProduceAll ? "text-emerald-700" : "text-rose-700"}`}>
            {canProduceAll ? "Materials available" : "Material shortage"}
          </p>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 sm:px-5">
          <h2 className="text-sm font-bold text-slate-900">Order plans</h2>
          <p className="mt-1 text-xs text-slate-500">
            Open plans reserve demand in the material shortage calculation.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Order ID</th>
                <th className="px-4 py-3.5 font-semibold">Yantra</th>
                <th className="px-4 py-3.5 font-semibold">Customer</th>
                <th className="px-4 py-3.5 font-semibold">Quantity</th>
                <th className="px-4 py-3.5 font-semibold">Materials</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inventory.orders.map((order) => {
                const yantra = inventory.yantras.find(
                  (item) => item.id === order.yantraId,
                );
                const requirements = getOrderRequirements(
                  order,
                  inventory.yantras,
                  inventory.materials,
                );
                const orderShortage = requirements.some(
                  (item) =>
                    (plannedDemand[item.materialId] ?? 0) > item.available,
                );
                const isOpen =
                  order.status !== "Completed" && order.status !== "Cancelled";

                return (
                  <Fragment key={order.id}>
                  <tr>
                    <td className="px-5 py-4 font-mono font-semibold text-indigo-700">
                      {order.id}
                      <span className="mt-1 block font-sans text-[10px] font-normal text-slate-400">
                        {order.createdAt}
                      </span>
                    </td>
                    <td className="px-4 py-4 font-semibold text-slate-800">
                      {yantra?.name ?? "Yantra removed"}
                    </td>
                    <td className="px-4 py-4 text-slate-600">{order.customer}</td>
                    <td className="px-4 py-4 font-semibold text-slate-800">
                      {formatQuantity(order.quantity)} units
                    </td>
                    <td className="px-4 py-4">
                      {order.status === "Completed" ? (
                        <StatusBadge tone="success">Consumed</StatusBadge>
                      ) : order.status === "Cancelled" ? (
                        <StatusBadge>Released</StatusBadge>
                      ) : orderShortage ? (
                        <StatusBadge tone="danger">Shortage</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">Available</StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge
                        tone={
                          order.status === "Completed"
                            ? "success"
                            : order.status === "Cancelled"
                              ? "neutral"
                              : "info"
                        }
                      >
                        {order.status}
                      </StatusBadge>
                    </td>
                    <td className="px-5 py-4 text-right">
                      {isOpen ? (
                        <div className="flex justify-end gap-2">
                          <button
                            className="rounded-lg border border-slate-200 px-2.5 py-2 font-semibold text-indigo-700 hover:bg-indigo-50"
                            onClick={() =>
                              setExpandedOrderId(
                                expandedOrderId === order.id ? null : order.id,
                              )
                            }
                            type="button"
                          >
                            {expandedOrderId === order.id ? "Hide BOM" : "BOM"}
                          </button>
                          <button
                            className="rounded-lg border border-slate-200 px-2.5 py-2 font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            disabled={!canProduceAll}
                            onClick={() => updateOrderStatus(order.id, "Completed")}
                            title={
                              canProduceAll
                                ? "Complete production and consume materials"
                                : "Resolve planned material shortages first"
                            }
                            type="button"
                          >
                            Complete
                          </button>
                          <button
                            aria-label={`Cancel ${order.id}`}
                            className="rounded-lg px-2 py-2 font-semibold text-rose-600 hover:bg-rose-50"
                            onClick={() => updateOrderStatus(order.id, "Cancelled")}
                            type="button"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                  {expandedOrderId === order.id && (
                    <tr>
                      <td className="bg-slate-50/80 px-5 py-4" colSpan="7">
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {requirements.map((item) => {
                            const plannedShortage = Math.max(
                              0,
                              (plannedDemand[item.materialId] ?? 0) -
                                item.available,
                            );

                            return (
                            <div
                              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                              key={item.materialId}
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-xs font-semibold text-slate-800">
                                  {item.name}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-slate-500">
                                  {item.materialId} · need {formatQuantity(item.required)} {item.unit}
                                </span>
                              </span>
                              {plannedShortage ? (
                                <span className="shrink-0 text-[10px] font-bold text-rose-700">
                                  Short {formatQuantity(plannedShortage)} total
                                </span>
                              ) : (
                                <span className="shrink-0 text-[10px] font-semibold text-emerald-700">
                                  Covered
                                </span>
                              )}
                            </div>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              })}
              {!inventory.orders.length && (
                <tr>
                  <td className="px-5 py-10 text-center text-sm text-slate-500" colSpan="7">
                    No orders yet. Create an order to calculate material requirements.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {showForm && (
        <OrderForm
          inventory={inventory}
          onClose={() => setShowForm(false)}
          onSave={saveOrder}
        />
      )}
    </div>
  );
}

export default Orders;
