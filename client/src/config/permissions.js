export const APP_TABS = [
  { key: "dashboard", label: "Dashboard" },
  { key: "pos", label: "POS Billing (Sell)" },
  { key: "receive", label: "Receive Stock (GRN)" },
  { key: "lookup", label: "Scan & Lookup" },
  { key: "materials", label: "Raw Materials" },
  { key: "products", label: "Products & Stock" },
  { key: "yantras", label: "Yantras & BOM" },
  { key: "orders", label: "Production Orders" },
  { key: "orders_create", label: "Create Production Orders" },
  { key: "customers", label: "Customers" },
  { key: "customer_analytics", label: "Customer Analytics" },
  { key: "alerts", label: "Alerts" },
  { key: "sales", label: "Sales History" },
  { key: "receipts", label: "Goods Receipts" },
  { key: "movements", label: "Movements" },
  { key: "stocktake", label: "Stock Adjustment" },
  { key: "labels", label: "Barcode Labels" },
  { key: "scanner_test", label: "Scanner Test" },
  { key: "users", label: "Team & Roles" },
];

export const ALL_TAB_KEYS = APP_TABS.map((t) => t.key);

export const DEFAULT_PERMISSIONS = {
  admin: ALL_TAB_KEYS,
  // Creating production orders is granted per person by an admin.
  manager: ALL_TAB_KEYS.filter((k) => k !== "users" && k !== "orders_create"),
  cashier: ["dashboard", "pos", "lookup", "products", "orders", "customers", "sales", "scanner_test"],
  dealer: ["dashboard", "receive", "lookup", "materials", "stocktake", "receipts", "scanner_test"],
};

export function hasTabAccess(user, tabKey) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const perms = Array.isArray(user.permissions) ? user.permissions : DEFAULT_PERMISSIONS[user.role] || [];
  return perms.includes(tabKey);
}
