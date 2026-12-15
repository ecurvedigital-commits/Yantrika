import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeftRight,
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
  ShoppingCart,
  Sparkles,
  Sun,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { api } from "../services/api.js";
import { BubbleIcon } from "./BubbleIcon.jsx";
import { YantrikaLogo } from "./YantrikaLogo.jsx";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard, tone: "indigo", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/pos", label: "POS Billing (Sell)", icon: ShoppingCart, tone: "emerald", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/receive", label: "Receive Stock (GRN)", icon: PackagePlus, tone: "sky", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/lookup", label: "Scan & Lookup", icon: Search, tone: "indigo", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/materials", label: "Materials", icon: Boxes, tone: "emerald", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/products", label: "Products & Stock", icon: Sparkles, tone: "emerald", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/yantras", label: "Yantras & BOM", icon: Sparkles, tone: "indigo", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/orders", label: "Orders", icon: ClipboardList, tone: "amber", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/alerts", label: "Alerts", icon: AlertTriangle, tone: "rose", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/sales", label: "Sales History", icon: Receipt, tone: "emerald", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/receipts", label: "Goods Receipts", icon: PackagePlus, tone: "sky", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/movements", label: "Movements", icon: ArrowLeftRight, tone: "sky", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/stocktake", label: "Physical Stock Count", icon: ClipboardCheck, tone: "amber", roles: ["admin", "manager"] },
  { to: "/labels", label: "Barcode Labels", icon: Barcode, tone: "slate", roles: ["admin", "manager"] },
  { to: "/settings/scanner-test", label: "Scanner Test", icon: Barcode, tone: "sky", roles: ["admin", "manager", "cashier", "dealer"] },
  { to: "/users", label: "Team & Roles", icon: Users, tone: "indigo", roles: ["admin"] },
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
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user?.role));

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
