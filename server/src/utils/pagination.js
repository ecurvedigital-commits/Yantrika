export const MAX_PAGE_SIZE = 100;

export function pageParams({ page = 1, limit = 20 }) {
  const safeLimit = Math.min(Math.max(limit, 1), MAX_PAGE_SIZE);
  const safePage = Math.max(page, 1);
  return { page: safePage, limit: safeLimit, skip: (safePage - 1) * safeLimit };
}

export function pageResult(items, total, { page, limit }) {
  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function sortSpec(sort, allowed, fallback = "-createdAt") {
  const value = sort && allowed.includes(sort.replace(/^-/, "")) ? sort : fallback;
  const field = value.replace(/^-/, "");
  return { [field]: value.startsWith("-") ? -1 : 1, _id: 1 };
}
