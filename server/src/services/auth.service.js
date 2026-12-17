import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { getEnv } from "../config/env.js";
import { User } from "../models/User.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { ApiError } from "../utils/ApiError.js";
import { randomToken, sha256 } from "../utils/tokens.js";
import { ACCESS_COOKIE } from "../middleware/auth.js";
import { issueCsrfToken, CSRF_COOKIE } from "../middleware/csrf.js";
import { audit } from "./audit.service.js";
import { hashPassword } from "./user.service.js";
import { resolvePermissions } from "../config/permissions.js";

export const REFRESH_COOKIE = "yk_rt";
const REFRESH_PATH = "/api/v1/auth";
const GENERIC_LOGIN_ERROR = "Invalid credentials, or the account is temporarily locked.";
const REUSE_GRACE_MS = 30_000;

// Compared against when the account does not exist, so timing does not reveal it.
let dummyHash;
const getDummyHash = async () => (dummyHash ??= await bcrypt.hash(randomToken(), getEnv().BCRYPT_COST));

function cookieBase() {
  const env = getEnv();
  return { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: env.COOKIE_SAMESITE };
}

export function publicUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    userId: user.userId,
    role: user.role,
    permissions: resolvePermissions(user),
  };
}

async function issueSession(user, res, ctx, family = randomToken()) {
  const env = getEnv();
  const accessToken = jwt.sign({ sub: String(user._id), role: user.role, tv: user.tokenVersion }, env.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    issuer: "yantrika",
    audience: "yantrika-app",
  });
  const refreshToken = randomToken(32);
  const refreshMs = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
  await RefreshToken.create({
    tokenHash: sha256(refreshToken),
    user: user._id,
    family,
    tokenVersion: user.tokenVersion,
    expiresAt: new Date(Date.now() + refreshMs),
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  });

  res.cookie(ACCESS_COOKIE, accessToken, { ...cookieBase(), path: "/", maxAge: env.JWT_ACCESS_TTL_SECONDS * 1000 });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieBase(), path: REFRESH_PATH, maxAge: refreshMs });
  issueCsrfToken(res);
  return { accessExpiresIn: env.JWT_ACCESS_TTL_SECONDS };
}

export function clearSessionCookies(res) {
  const base = cookieBase();
  res.clearCookie(ACCESS_COOKIE, { ...base, path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...base, path: REFRESH_PATH });
  res.clearCookie(CSRF_COOKIE, { secure: base.secure, sameSite: base.sameSite, path: "/" });
}

export async function login({ identifier, password }, res, ctx) {
  const env = getEnv();
  const normalised = identifier.trim();
  const filter = normalised.includes("@") ? { email: normalised.toLowerCase() } : { userId: normalised.toUpperCase() };
  const user = await User.findOne(filter).select("+passwordHash +failedLoginAttempts +lockUntil").lean();

  if (!user) {
    await bcrypt.compare(password, await getDummyHash());
    await audit(ctx, "auth.login_failed", "User", null, { identifier: normalised.slice(0, 80), reason: "unknown" });
    throw ApiError.unauthorized(GENERIC_LOGIN_ERROR, { code: "INVALID_CREDENTIALS" });
  }

  const locked = user.lockUntil && user.lockUntil > new Date();
  const passwordOk = await bcrypt.compare(password, user.passwordHash);

  if (locked || !user.isActive || !passwordOk) {
    if (!locked && user.isActive && !passwordOk) {
      const attempts = (user.failedLoginAttempts ?? 0) + 1;
      const lock = attempts >= env.LOGIN_MAX_ATTEMPTS;
      await User.updateOne(
        { _id: user._id },
        lock
          ? { $set: { failedLoginAttempts: 0, lockUntil: new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60_000) } }
          : { $inc: { failedLoginAttempts: 1 } },
      );
      await audit({ ...ctx, user: { id: String(user._id), userId: user.userId } }, lock ? "auth.account_locked" : "auth.login_failed", "User", user._id, { reason: "password" });
    } else {
      await audit({ ...ctx, user: { id: String(user._id), userId: user.userId } }, "auth.login_blocked", "User", user._id, { reason: locked ? "locked" : "inactive" });
    }
    throw ApiError.unauthorized(GENERIC_LOGIN_ERROR, { code: "INVALID_CREDENTIALS" });
  }

  await User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() } });
  const session = await issueSession(user, res, ctx);
  await audit({ ...ctx, user: { id: String(user._id), userId: user.userId } }, "auth.login", "User", user._id);
  return { user: publicUser(user), ...session };
}

/** Rotates the refresh token. Reuse of an already-rotated token revokes the whole family. */
export async function refresh(rawToken, res, ctx) {
  if (!rawToken) throw ApiError.unauthorized("Session expired", { code: "NO_REFRESH" });
  const tokenHash = sha256(rawToken);
  const now = new Date();

  const current = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { revokedAt: now } },
    { new: false },
  ).lean();

  if (!current) {
    const known = await RefreshToken.findOne({ tokenHash }).lean();
    if (known?.revokedAt && now - known.revokedAt > REUSE_GRACE_MS) {
      await RefreshToken.updateMany({ family: known.family, revokedAt: null }, { $set: { revokedAt: now } });
      await audit({ ...ctx, user: { id: String(known.user) } }, "auth.refresh_reuse_detected", "User", known.user, { family: known.family });
    }
    clearSessionCookies(res);
    throw ApiError.unauthorized("Session expired", { code: known?.revokedAt ? "REFRESH_REUSED" : "REFRESH_INVALID" });
  }

  const user = await User.findById(current.user, { name: 1, email: 1, userId: 1, role: 1, isActive: 1, tokenVersion: 1 }).lean();
  if (!user || !user.isActive || user.tokenVersion !== current.tokenVersion) {
    clearSessionCookies(res);
    throw ApiError.unauthorized("Session expired", { code: "TOKEN_REVOKED" });
  }

  const session = await issueSession(user, res, ctx, current.family);
  return { user: publicUser(user), ...session };
}

export async function logout(rawToken, res, ctx) {
  if (rawToken) {
    const token = await RefreshToken.findOneAndUpdate({ tokenHash: sha256(rawToken), revokedAt: null }, { $set: { revokedAt: new Date() } }).lean();
    if (token) await RefreshToken.updateMany({ family: token.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
  clearSessionCookies(res);
  if (ctx.user) await audit(ctx, "auth.logout", "User", ctx.user.id);
}

export async function changeOwnPassword(userId, { currentPassword, newPassword }, res, ctx) {
  const user = await User.findById(userId).select("+passwordHash").lean();
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw ApiError.badRequest("Current password is incorrect");
  }
  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: { passwordHash: await hashPassword(newPassword) }, $inc: { tokenVersion: 1 } },
    { new: true },
  ).lean();
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await audit(ctx, "auth.password_change", "User", userId);
  return issueSession(updated, res, ctx);
}
