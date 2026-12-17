import jwt from "jsonwebtoken";
import { getEnv } from "../config/env.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { resolvePermissions } from "../config/permissions.js";

export const ACCESS_COOKIE = "yk_at";

/** Verifies the access-token cookie and loads a minimal user onto req.user. */
export async function authenticate(req, res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return next(ApiError.unauthorized());

  let payload;
  try {
    payload = jwt.verify(token, getEnv().JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: "yantrika",
      audience: "yantrika-app",
    });
  } catch {
    return next(ApiError.unauthorized("Session expired", { code: "TOKEN_EXPIRED" }));
  }

  const user = await User.findById(payload.sub, { name: 1, email: 1, userId: 1, role: 1, permissions: 1, isActive: 1, deletedAt: 1, tokenVersion: 1 }).lean();
  if (!user || !user.isActive || user.deletedAt || user.tokenVersion !== payload.tv) {
    return next(ApiError.unauthorized("Session is no longer valid", { code: "TOKEN_REVOKED" }));
  }

  req.user = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    userId: user.userId,
    role: user.role,
    permissions: resolvePermissions(user),
  };
  next();
}

/** Role-based access control. */
export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    next();
  };
}

export function requireTab(tabKey) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.role === "admin") return next();
    if (!Array.isArray(req.user.permissions) || !req.user.permissions.includes(tabKey)) {
      return next(ApiError.forbidden(`Access denied: you do not have permission for "${tabKey}".`));
    }
    next();
  };
}

export function requireAnyTab(...tabKeys) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.role === "admin") return next();
    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (!tabKeys.some((k) => perms.includes(k))) {
      return next(ApiError.forbidden(`Access denied: requires permission for one of [${tabKeys.join(", ")}].`));
    }
    next();
  };
}

export const ROLE_GROUPS = {
  admin: ["admin"],
  staff: ["admin", "manager"],
  everyone: ["admin", "manager", "cashier", "dealer"],
};
