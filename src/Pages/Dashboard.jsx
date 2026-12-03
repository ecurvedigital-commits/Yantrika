import { Link } from "react-router-dom";
import PageHeader, { Panel, StatusBadge } from "../components/PageHeader";
import { useInventory } from "../context/useInventory";
import {
  formatQuantity,
  getInventoryAlerts,
  getOrderRequirements,
  getPlannedDemand,
} from "../data/inventory";

function Dashboard() {
  const { inventory } = useInventory();
  const todayLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const activeOrders = inventory.orders.filter(
    (order) => order.status !== "Completed" && order.status !== "Cancelled",
  );
  const alerts = getInventoryAlerts(
    inventory.materials,
    inventory.orders,
    inventory.yantras,
  );
  const plannedDemand = getPlannedDemand(inventory.orders, inventory.yantras);
  const featuredOrder = activeOrders[0];
  const featuredRequirements = featuredOrder
    ? getOrderRequirements(
        featuredOrder,
        inventory.yantras,
        inventory.materials,
      )
    : [];
  const metrics = [
    {
      label: "Yantra designs",
      value: inventory.yantras.length,
      note: "Product recipes ready",
      icon: "✳",
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Material types",
      value: inventory.materials.length,
      note: `${inventory.materials.filter((material) => material.stock > 0).length} currently in stock`,
      icon: "▤",
      tone: "bg-sky-50 text-sky-700",
    },
    {
      label: "Open orders",
      value: activeOrders.length,
      note: `${formatQuantity(
        activeOrders.reduce((total, order) => total + order.quantity, 0),
      )} units to plan`,
      icon: "▣",
      tone: "bg-violet-50 text-violet-700",
    },
    {
      label: "Material alerts",
      value: alerts.length,
      note: "Shortage or reorder needed",
      icon: "!",
      tone: alerts.length ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader
        description="Plan yantra production, check material requirements, and stay ahead of stock shortages."
        eyebrow={`${todayLabel} · Vasu's workspace`}
        title="Inventory overview"
        action={
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-violet-500"
            to="/dashboard/orders"
          >
            + Create order
          </Link>
        }
      />

      <section
        aria-label="Inventory summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
      >
        {metrics.map((metric) => (
          <Panel className="p-5" key={metric.label}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-slate-500">{metric.label}</p>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold ${metric.tone}`}
              >
                {metric.icon}
              </span>
            </div>
            <p className="mt-4 text-3xl font-bold tracking-tight text-slate-950">
              {metric.value}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">{metric.note}</p>
          </Panel>
        ))}
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
            <div>
              <h2 className="font-bold text-slate-900">Order material planner</h2>
              <p className="mt-1 text-xs text-slate-500">
                Live component quantities against current stock
              </p>
            </div>
            {featuredOrder && (
              <StatusBadge tone="info">{featuredOrder.id} · {formatQuantity(featuredOrder.quantity)} units</StatusBadge>
            )}
          </div>
          {featuredOrder ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-indigo-50/60 px-5 py-3.5 text-sm sm:px-6">
                <span className="font-semibold text-slate-800">
                  {inventory.yantras.find((item) => item.id === featuredOrder.yantraId)?.name ?? "Yantra"}
                </span>
                <span className="text-xs text-slate-500">
                  Total planned demand across open orders
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold sm:px-6">Material</th>
                      <th className="px-4 py-3 font-semibold">Required</th>
                      <th className="px-4 py-3 font-semibold">Available</th>
                      <th className="px-5 py-3 text-right font-semibold sm:px-6">Plan status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {featuredRequirements.map((requirement) => {
                      const material = inventory.materials.find(
                        (item) => item.id === requirement.materialId,
                      );
                      const totalDemand = plannedDemand[requirement.materialId] ?? 0;
                      const shortage = Math.max(0, totalDemand - requirement.available);

                      return (
                        <tr key={requirement.materialId}>
                          <td className="px-5 py-3.5 sm:px-6">
                            <span className="block font-semibold text-slate-800">
                              {requirement.name}
                            </span>
                            <span className="mt-0.5 block text-[10px] text-slate-400">
                              {requirement.materialId}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-slate-700">
                            {formatQuantity(totalDemand)} {requirement.unit}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">
                            {formatQuantity(requirement.available)} {requirement.unit}
                          </td>
                          <td className="px-5 py-3.5 text-right sm:px-6">
                            {shortage > 0 ? (
                              <StatusBadge tone="danger">
                                Short {formatQuantity(shortage)}
                              </StatusBadge>
                            ) : material && material.stock - totalDemand <= material.minimumStock ? (
                              <StatusBadge tone="warning">Reorder soon</StatusBadge>
                            ) : (
                              <StatusBadge tone="success">Sufficient</StatusBadge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-slate-100 px-5 py-4 sm:px-6">
                <Link
                  className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
                  to="/dashboard/orders"
                >
                  Open order planner <span aria-hidden="true">→</span>
                </Link>
              </div>
            </>
          ) : (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No open orders yet</p>
              <Link
                className="mt-3 inline-block text-xs font-semibold text-indigo-700"
                to="/dashboard/orders"
              >
                Create a production order
              </Link>
            </div>
          )}
        </Panel>

        <Panel className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">Needs attention</h2>
              <p className="mt-1 text-xs text-slate-500">Materials to replenish</p>
            </div>
            <StatusBadge tone={alerts.length ? "warning" : "success"}>
              {alerts.length} alerts
            </StatusBadge>
          </div>
          <div className="mt-5 space-y-3">
            {alerts.slice(0, 4).map((alert) => (
              <div
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                key={alert.id}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {alert.name}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {alert.shortage > 0
                      ? `${formatQuantity(alert.shortage)} ${alert.unit} short for planned orders`
                      : `${formatQuantity(alert.remaining)} ${alert.unit} left after orders`}
                  </p>
                </div>
                <StatusBadge tone={alert.severity === "Critical" ? "danger" : "warning"}>
                  {alert.severity}
                </StatusBadge>
              </div>
            ))}
            {!alerts.length && (
              <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
                No materials currently need attention.
              </p>
            )}
          </div>
          <Link
            className="mt-5 inline-block text-xs font-semibold text-indigo-700 hover:text-indigo-900"
            to="/dashboard/alerts"
          >
            Review all alerts <span aria-hidden="true">→</span>
          </Link>
        </Panel>
      </section>

      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">Yantra designs</h2>
              <p className="mt-1 text-xs text-slate-500">
                Product dimensions and bill of materials
              </p>
            </div>
            <Link
              aria-label="View all yantra designs"
              className="text-xs font-semibold text-indigo-700"
              to="/dashboard/yantras"
            >
              View all
            </Link>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {inventory.yantras.slice(0, 3).map((yantra) => (
              <Link
                className="flex items-center justify-between gap-3 py-3.5"
                key={yantra.id}
                to="/dashboard/yantras"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {yantra.name}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {yantra.id} · {yantra.dimensions}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-slate-400">
                  {yantra.materials.length} materials →
                </span>
              </Link>
            ))}
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">Latest orders</h2>
              <p className="mt-1 text-xs text-slate-500">
                Production demand being planned
              </p>
            </div>
            <Link
              aria-label="View all production orders"
              className="text-xs font-semibold text-indigo-700"
              to="/dashboard/orders"
            >
              View all
            </Link>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {inventory.orders.slice(0, 3).map((order) => {
              const yantra = inventory.yantras.find(
                (item) => item.id === order.yantraId,
              );

              return (
                <div
                  className="flex items-center justify-between gap-3 py-3.5"
                  key={order.id}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {order.id} · {yantra?.name ?? "Unknown yantra"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatQuantity(order.quantity)} units · {order.customer}
                    </p>
                  </div>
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
                </div>
              );
            })}
            {!inventory.orders.length && (
              <p className="py-6 text-sm text-slate-500">No orders created.</p>
            )}
          </div>
        </Panel>
      </section>

      <p className="mt-6 text-center text-[11px] text-slate-400">
        Sample BOM figures are editable estimates. Confirm actual workshop specifications before production.
      </p>
    </div>
  );
}

export default Dashboard;
