const BASE = (import.meta.env.VITE_API_URL || "/api/v1").replace(/\/$/, "");
const ORIGIN = BASE.startsWith("http") ? new URL(BASE).origin : "";
const CSRF_COOKIE = "yk_csrf";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function readCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

export class ApiClientError extends Error {
  constructor(status, message, { code, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let refreshPromise = null;

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function request(path, options = {}, retryOnAuth = true) {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;

  if (!isFormData && options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!SAFE_METHODS.has(method)) {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) headers.set("X-CSRF-Token", csrf);
  }

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
    body: isFormData || typeof options.body === "string" ? options.body : options.body ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && retryOnAuth && !path.startsWith("/auth/login") && !path.startsWith("/auth/refresh")) {
    if (path === "/auth/me" && !readCookie(CSRF_COOKIE)) {
      throw new ApiClientError(401, "Authentication required", { code: "UNAUTHORIZED" });
    }
    const ok = await refreshSession();
    if (ok) return request(path, options, false);
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await res.json() : await res.text();

  if (!res.ok) {
    const err = data?.error || {};
    throw new ApiClientError(res.status, err.message || "Request failed", {
      code: err.code,
      details: err.details,
    });
  }

  return data;
}

function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}

export const api = {
  health: async () => {
    const res = await fetch(`${ORIGIN}/api/health`, { credentials: "include" });
    if (!res.ok) throw new Error("API offline");
    return res.json();
  },
  imageUrl: (id) => (id ? `${ORIGIN}/api/images/${id}` : null),
  qrImageUrl: (entityType, id, format = "png") => `${BASE}/qr/${entityType}/${id}/image?format=${format}`,

  auth: {
    login: (body) => request("/auth/login", { method: "POST", body }, false),
    logout: () => request("/auth/logout", { method: "POST" }, false),
    me: () => request("/auth/me"),
    changePassword: (body) => request("/auth/password", { method: "POST", body }),
  },

  dashboard: {
    summary: () => request("/dashboard"),
  },

  alerts: {
    list: () => request("/alerts"),
  },

  materials: {
    list: (params) => request(`/materials${qs(params)}`),
    get: (id) => request(`/materials/${id}`),
    create: (body) => request("/materials", { method: "POST", body }),
    update: (id, body) => request(`/materials/${id}`, { method: "PATCH", body }),
    remove: (id) => request(`/materials/${id}`, { method: "DELETE" }),
    restore: (id) => request(`/materials/${id}/restore`, { method: "POST" }),
    uploadImage: (id, file) => {
      const form = new FormData();
      form.append("image", file);
      return request(`/materials/${id}/image`, { method: "POST", body: form });
    },
    deleteImage: (id) => request(`/materials/${id}/image`, { method: "DELETE" }),
  },

  yantras: {
    list: (params) => request(`/yantras${qs(params)}`),
    get: (id) => request(`/yantras/${id}`),
    create: (body) => request("/yantras", { method: "POST", body }),
    update: (id, body) => request(`/yantras/${id}`, { method: "PATCH", body }),
    remove: (id) => request(`/yantras/${id}`, { method: "DELETE" }),
    restore: (id) => request(`/yantras/${id}/restore`, { method: "POST" }),
    uploadImage: (id, file) => {
      const form = new FormData();
      form.append("image", file);
      return request(`/yantras/${id}/image`, { method: "POST", body: form });
    },
    deleteImage: (id) => request(`/yantras/${id}/image`, { method: "DELETE" }),
  },

  orders: {
    list: (params) => request(`/orders${qs(params)}`),
    get: (id) => request(`/orders/${id}`),
    create: (body) => request("/orders", { method: "POST", body }),
    update: (id, body) => request(`/orders/${id}`, { method: "PATCH", body }),
    remove: (id) => request(`/orders/${id}`, { method: "DELETE" }),
    changeStatus: (id, status, quantity) =>
      request(`/orders/${id}/status`, { method: "POST", body: { status, ...(quantity ? { quantity } : {}) } }),
    clearHistory: (id) => request(`/orders/${id}/history`, { method: "DELETE" }),
    clearHistoryBulk: (status) => request(`/orders/history${qs({ status })}`, { method: "DELETE" }),
    issueMaterials: (id, body) => request(`/orders/${id}/issue-materials`, { method: "POST", body }),
  },

  movements: {
    list: (params) => request(`/movements${qs(params)}`),
    create: (body) => request("/movements", { method: "POST", body }),
    adjust: (body) => request("/movements/adjust", { method: "POST", body }),
    exportUrl: (params) => `${BASE}/movements/export${qs(params)}`,
    remove: (id) => request(`/movements/${id}`, { method: "DELETE" }),
    removeBulk: (params) => request(`/movements${qs(params)}`, { method: "DELETE" }),
  },

  qr: {
    resolve: (token) => request(`/qr/${encodeURIComponent(token)}/resolve`),
    regenerateEntity: (entityType, id) => request(`/qr/${entityType}/${id}/regenerate`, { method: "POST" }),
  },

  barcode: {
    resolve: (code) => request(`/barcode/${encodeURIComponent(code.trim())}`),
    assign: (body) => request("/barcode/assign", { method: "POST", body }),
    generate: (body) => request("/barcode/generate", { method: "POST", body }),
    imageUrl: (itemType, id, format = "svg") => `${BASE}/barcode/image/${itemType}/${id}?format=${format}`,
  },

  receipts: {
    list: (params) => request(`/receipts${qs(params)}`),
    get: (id) => request(`/receipts/${id}`),
    create: (body) => request("/receipts", { method: "POST", body }),
  },

  sales: {
    list: (params) => request(`/sales${qs(params)}`),
    get: (id) => request(`/sales/${id}`),
    create: (body) => request("/sales", { method: "POST", body }),
    void: (id, payload) =>
      request(`/sales/${id}/void`, {
        method: "POST",
        body: typeof payload === "string" ? { reason: payload } : payload,
      }),
    exportUrl: (params) => `${BASE}/sales/export${qs(params)}`,
    remove: (id) => request(`/sales/${id}`, { method: "DELETE" }),
    removeBulk: (params) => request(`/sales${qs(params)}`, { method: "DELETE" }),
  },

  stocktake: (body) => request("/movements/adjust", { method: "POST", body }),

  users: {
    dealers: () => request("/users/dealers"),
    list: (params) => request(`/users${qs(params)}`),
    create: (body) => request("/users", { method: "POST", body }),
    update: (id, body) => request(`/users/${id}`, { method: "PATCH", body }),
    resetPassword: (id, password) => request(`/users/${id}/password`, { method: "POST", body: { password } }),
    remove: (id) => request(`/users/${id}`, { method: "DELETE" }),
  },

  customers: {
    list: (params) => request(`/customers${qs(params)}`),
    get: (id) => request(`/customers/${id}`),
    create: (body) => request("/customers", { method: "POST", body }),
    update: (id, body) => request(`/customers/${id}`, { method: "PATCH", body }),
    remove: (id) => request(`/customers/${id}`, { method: "DELETE" }),
    restore: (id) => request(`/customers/${id}/restore`, { method: "POST" }),
    receiptUrl: (id, params) => `${BASE}/customers/${id}/receipt${qs(params)}`,
  },

  customerOrders: {
    list: (params) => request(`/customer-orders${qs(params)}`),
    get: (id) => request(`/customer-orders/${id}`),
    create: (body) => request("/customer-orders", { method: "POST", body }),
    update: (id, body) => request(`/customer-orders/${id}`, { method: "PATCH", body }),
    deliver: (id, body) => request(`/customer-orders/${id}/deliver`, { method: "POST", body }),
    produce: (id, items) => request(`/customer-orders/${id}/produce`, { method: "POST", body: { items } }),
    remove: (id) => request(`/customer-orders/${id}`, { method: "DELETE" }),
  },

  analytics: {
    customers: (params) => request(`/analytics/customers${qs(params)}`),
  },
};

export function createIdempotencyKey(prefix = "scan") {
  return `${prefix}:${crypto.randomUUID()}`;
}
