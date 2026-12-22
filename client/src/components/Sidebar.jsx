import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Barcode,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Moon,
  PackagePlus,
  Receipt,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { hasTabAccess } from "../config/permissions.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { api } from "../services/api.js";
import { BubbleIcon } from "./BubbleIcon.jsx";
import { YantrikaLogo } from "./YantrikaLogo.jsx";

const NAV_ITEMS = [
  { to: "/dashboard", tab: "dashboard", label: "Dashboard", icon: LayoutDashboard, tone: "indigo" },
  { to: "/pos", tab: "pos", label: "POS Billing (Sell)", icon: ShoppingCart, tone: "emerald" },
  { to: "/receive", tab: "receive", label: "Receive Stock (GRN)", icon: PackagePlus, tone: "sky" },
  { to: "/lookup", tab: "lookup", label: "Scan & Lookup", icon: Search, tone: "indigo" },
  { to: "/materials", tab: "materials", label: "Raw Materials", icon: Boxes, tone: "emerald" },
  { to: "/products", tab: "products", label: "Products & Stock", icon: Sparkles, tone: "emerald" },
  { to: "/yantras", tab: "yantras", label: "Yantras & BOM", icon: Sparkles, tone: "indigo" },
  { to: "/orders", tab: "orders", label: "Production Orders", icon: ClipboardList, tone: "amber" },
  { to: "/customers", tab: "customers", label: "Customers", icon: UserCheck, tone: "sky" },
  { to: "/customer-orders", tab: "orders", label: "Customer Order Status", icon: ShoppingBag, tone: "indigo" },
  { to: "/analytics/customers", tab: "customer_analytics", label: "Customer Analytics", icon: BarChart3, tone: "emerald" },
  { to: "/alerts", tab: "alerts", label: "Alerts", icon: AlertTriangle, tone: "rose" },
  { to: "/sales", tab: "sales", label: "Sales History", icon: Receipt, tone: "emerald" },
  { to: "/receipts", tab: "receipts", label: "Goods Receipts", icon: PackagePlus, tone: "sky" },
  { to: "/movements", tab: "movements", label: "Movements", icon: ArrowLeftRight, tone: "sky" },
  { to: "/stocktake", tab: "stocktake", label: "Stock Adjustment", icon: ClipboardCheck, tone: "amber" },
  { to: "/labels", tab: "labels", label: "Barcode Labels", icon: Barcode, tone: "slate" },
  { to: "/settings/scanner-test", tab: "scanner_test", label: "Scanner Test", icon: Barcode, tone: "sky" },
  { to: "/users", tab: "users", label: "Team & Roles", icon: Users, tone: "indigo" },
];

export function Sidebar({ onNavigate }) {
  const { user, logout } = useAuth();
  const { dark, toggle } = useTheme();

  const health = useQuery({
    queryKey: ["api-health"],
    queryFn: api.health,
    refetchInterval: 30_000,
    retry: 1,
  });

  const isOnline = health.isSuccess && !health.isError;
  const visibleItems = NAV_ITEMS.filter((item) => hasTabAccess(user, item.tab));

  return (
    <aside className="no-print flex h-full flex-col justify-between overflow-y-auto border-r border-slate-200/70 bg-white/75 p-4 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/80">
      <div className="space-y-5">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-3">
            <YantrikaLogo className="h-10 w-10 rounded-xl shadow-md shadow-indigo-500/20" />
            <div>
              <span className="block text-base font-extrabold tracking-[0.12em] text-slate-900 dark:text-white">
                YANTRIKA
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                POS &amp; Inventory
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="rounded-xl border border-slate-200/80 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <nav className="space-y-1" aria-label="Primary navigation">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm font-semibold transition ${
                  isActive
                    ? "bg-indigo-50 text-indigo-700 shadow-sm dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-white"
                }`
              }
            >
              <BubbleIcon icon={item.icon} tone={item.tone} size="sm" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="mt-4 space-y-3 border-t border-slate-200/70 pt-4 dark:border-slate-800">
        <div
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
            isOnline
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
          }`}
          role="status"
        >
          {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          <span>{isOnline ? "API Connected" : "Reconnecting..."}</span>
        </div>

        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-white/60 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{user.name}</p>
              <p className="truncate text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {user.userId} · {user.role}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="rounded-xl p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
