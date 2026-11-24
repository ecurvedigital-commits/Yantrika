import { Link } from "react-router-dom";
import PageHeader, {
  Panel,
  StatusBadge,
} from "../components/PageHeader";
import { useInventory } from "../context/useInventory";
import { formatQuantity, getInventoryAlerts } from "../data/inventory";

function Alerts() {
  const { inventory } = useInventory();
  const alerts = getInventoryAlerts(
    inventory.materials,
    inventory.orders,
    inventory.yantras,
  );
  const criticalCount = alerts.filter(
    (alert) => alert.severity === "Critical",
  ).length;
  const reorderCount = alerts.filter((alert) => alert.severity === "Low").length;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader
        action={
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-violet-500"
            to="/dashboard/materials"
          >
            Replenish materials
          </Link>
        }
        description="Shortages use the combined demand from all open production orders. Reorder warnings also include your minimum stock level."
        eyebrow="Stock watch"
        title="Material alerts"
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Panel className="p-4">
          <p className="text-xs font-medium text-slate-500">Active alerts</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">{alerts.length}</p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-slate-500">Critical shortages</p>
          <p className="mt-2 text-2xl font-bold text-rose-700">{criticalCount}</p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-slate-500">Reorder warnings</p>
          <p className="mt-2 text-2xl font-bold text-amber-700">{reorderCount}</p>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 sm:px-5">
          <h2 className="text-sm font-bold text-slate-900">
            Replenishment recommendations
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Current stock is compared with all open-order requirements.
          </p>
        </div>
        {alerts.length ? (
          <div className="divide-y divide-slate-100">
            {alerts.map((alert) => {
              const targetStock = Math.max(alert.minimumStock * 2, alert.minimumStock + 1);
              const suggestedOrder = Math.max(
                alert.shortage,
                targetStock - alert.remaining,
                0,
              );

              return (
                <article
                  className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1.2fr)_repeat(4,minmax(6rem,0.7fr))_auto] sm:items-center sm:px-5"
                  key={alert.id}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-slate-900">
                        {alert.name}
                      </h3>
                      <StatusBadge tone={alert.severity === "Critical" ? "danger" : "warning"}>
                        {alert.severity}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {alert.id} · {alert.specification}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {alert.warehouse}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      In stock
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {formatQuantity(alert.stock)} {alert.unit}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Open-order demand
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {formatQuantity(alert.demand)} {alert.unit}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {alert.shortage ? "Short by" : "After orders"}
                    </p>
                    <p className={`mt-1 text-sm font-bold ${alert.shortage ? "text-rose-700" : "text-amber-700"}`}>
                      {formatQuantity(alert.shortage || Math.max(0, alert.remaining))} {alert.unit}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Suggested replenish
                    </p>
                    <p className="mt-1 text-sm font-bold text-indigo-700">
                      {formatQuantity(suggestedOrder)} {alert.unit}
                    </p>
                  </div>
                  <Link
                    className="inline-flex min-h-10 items-center justify-center rounded-xl border border-indigo-200 px-3 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                    to="/dashboard/materials"
                  >
                    Receive stock
                  </Link>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="p-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-lg text-emerald-700">
              ✓
            </span>
            <h3 className="mt-4 font-bold text-slate-900">All materials look good</h3>
            <p className="mt-1 text-sm text-slate-500">
              Open orders are covered and every material is above its reorder level.
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
}

export default Alerts;
