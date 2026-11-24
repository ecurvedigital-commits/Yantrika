import { useCallback, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { getInventoryAlerts } from "../data/inventory";
import { useInventory } from "../context/useInventory";
import FlashToast from "./FlashToast";
import Sidebar, { YantrikaLogo } from "./Sidebar";

function InventoryLayout() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const {
    inventory,
    syncStatus,
    syncError,
    lastSyncedAt,
    retrySync,
    refreshInventory,
  } = useInventory();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const toast = location.state?.toast;
  const dismissToast = useCallback(
    () => navigate(pathname, { replace: true, state: null }),
    [navigate, pathname],
  );

  if (!inventory) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-900/5">
          {syncStatus === "loading" ? (
            <>
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
              </span>
              <h1 className="mt-5 text-lg font-bold text-slate-900">
                Loading your workspace
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Loading saved inventory and production plans.
              </p>
            </>
          ) : (
            <>
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-lg font-bold text-rose-600">
                !
              </span>
              <h1 className="mt-5 text-lg font-bold text-slate-900">
                Workspace could not be loaded
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">{syncError}</p>
              <button
                className="mt-5 min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
                onClick={refreshInventory}
                type="button"
              >
                Retry connection
              </button>
            </>
          )}
        </div>
      </main>
    );
  }

  const alertCount = getInventoryAlerts(
    inventory.materials,
    inventory.orders,
    inventory.yantras,
  ).length;
  const navigationItems = [
    { name: "Overview", path: "/dashboard", badge: null },
    { name: "Yantras & BOM", path: "/dashboard/yantras", badge: inventory.yantras.length },
    { name: "Materials", path: "/dashboard/materials", badge: inventory.materials.length },
    { name: "Orders", path: "/dashboard/orders", badge: inventory.orders.length },
    { name: "Alerts", path: "/dashboard/alerts", badge: alertCount || null },
  ];
  const currentPage =
    navigationItems.find((item) => item.path === pathname)?.name ?? "Overview";

  return (
    <div className="relative min-h-screen w-full bg-white text-slate-900 selection:bg-indigo-100 selection:text-indigo-900">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -top-36 left-1/4 h-[32rem] w-[32rem] animate-bg-1 rounded-full bg-indigo-100/55 blur-3xl" />
        <div className="absolute right-[-6rem] top-1/3 h-[28rem] w-[28rem] animate-bg-2 rounded-full bg-teal-100/45 blur-3xl" />
        <div className="absolute -bottom-36 left-1/3 h-[30rem] w-[30rem] animate-bg-1 rounded-full bg-amber-100/45 blur-3xl" />
      </div>

      <Sidebar
        items={navigationItems}
        mobileOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        onSignOut={() => navigate("/login")}
      />

      <main className="relative z-10 min-w-0 lg:ml-64 lg:h-screen lg:overflow-y-auto lg:overscroll-contain">
        <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-8 sm:py-4">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileSidebarOpen}
                onClick={() => setMobileSidebarOpen(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 lg:hidden"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <path
                    d="M4 6h16M4 12h16M4 18h16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </button>
              <YantrikaLogo className="h-9 w-9 shrink-0 rounded-xl lg:hidden" />
              <div className="min-w-0">
                <p className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  {currentPage}
                </p>
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  Vasu&apos;s YANTRIKA Inventory Workspace
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                aria-label="Refresh inventory data"
                disabled={syncStatus !== "saved"}
                onClick={refreshInventory}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-indigo-700 disabled:cursor-wait disabled:opacity-50"
              >
                <svg
                  aria-hidden="true"
                  className={`h-4 w-4 ${syncStatus === "loading" ? "animate-spin" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <path
                    d="M20 7v5h-5M4 17v-5h5m-4.1-2A7.5 7.5 0 0 1 18 7l2 5M4 12l2 5a7.5 7.5 0 0 0 13.1-3"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.7"
                  />
                </svg>
              </button>
              <div
                aria-live="polite"
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold sm:text-xs ${
                  syncStatus === "error"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : syncStatus === "saving" || syncStatus === "loading"
                      ? "border-amber-200 bg-amber-50 text-amber-700"
                      : "border-emerald-100 bg-emerald-50 text-emerald-700"
                }`}
                title="Demo workspace data is stored in this browser. Connect a backend to sync across devices."
              >
                {syncStatus === "saving" || syncStatus === "loading" ? (
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-amber-300 border-t-amber-700" />
                ) : (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      syncStatus === "error" ? "bg-rose-500" : "bg-emerald-500"
                    }`}
                  />
                )}
                <span className="hidden sm:inline">
                  {syncStatus === "saving"
                    ? "Saving changes..."
                    : syncStatus === "loading"
                      ? "Refreshing..."
                      : syncStatus === "error"
                        ? "Sync issue"
                        : lastSyncedAt
                          ? `Saved ${new Date(lastSyncedAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}`
                          : "Demo data · local"}
                </span>
                <span className="sm:hidden">
                  {syncStatus === "saving"
                    ? "Saving"
                    : syncStatus === "loading"
                      ? "Loading"
                      : syncStatus === "error"
                        ? "Retry"
                        : "Demo"}
                </span>
              </div>
            </div>
          </div>
        </header>

        {syncStatus === "error" && (
          <div
            className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 sm:mx-8"
            role="alert"
          >
            <span>{syncError || "The latest changes have not been saved."}</span>
            <button
              className="font-bold underline underline-offset-2"
              onClick={retrySync}
              type="button"
            >
              Retry save
            </button>
          </div>
        )}
        <Outlet />
        {toast && <FlashToast toast={toast} onClose={dismissToast} />}
      </main>
    </div>
  );
}

export default InventoryLayout;
