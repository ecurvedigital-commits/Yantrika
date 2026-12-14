import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { slowDown } from "express-slow-down";
import { getEnv } from "../config/env.js";
import { MongoRateLimitStore } from "./mongoRateLimitStore.js";

const env = getEnv();
const windowMs = env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000;

function limitHandler(req, res, next, options) {
  res.status(options.statusCode).json({
    error: { code: "TOO_MANY_REQUESTS", message: "Too many requests. Please wait a few minutes and try again." },
  });
}

function createLimiter(prefix, limit, extra = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store: new MongoRateLimitStore({ prefix }),
    handler: limitHandler,
    passOnStoreError: false,
    ...extra,
  });
}

const ipKey = (req) => ipKeyGenerator(req.ip ?? "unknown");

const accountKey = (req) => {
  const identifier = typeof req.body?.identifier === "string" ? req.body.identifier.trim().toLowerCase() : "";
  return `${ipKey(req)}|${identifier.slice(0, 254)}`;
};

export const globalLimiter = createLimiter("global", env.RATE_LIMIT_GLOBAL_MAX, {
  skip: (req) => req.path === "/api/health" || req.path === "/api/ready",
});

/** Login: per-IP limit plus a stricter per-IP+account limit. */
export const loginIpLimiter = createLimiter("login-ip", env.RATE_LIMIT_LOGIN_MAX, {
  keyGenerator: ipKey,
  skipSuccessfulRequests: true,
});
export const loginAccountLimiter = createLimiter("login-acct", env.RATE_LIMIT_LOGIN_ACCOUNT_MAX, {
  keyGenerator: accountKey,
  skipSuccessfulRequests: true,
});

/** Progressive delay on repeated login attempts (500ms, 1s, 1.5s ... up to 10s). */
export const loginSlowDown = slowDown({
  windowMs,
  delayAfter: 3,
  delayMs: (hits) => (hits - 3) * 500,
  maxDelayMs: 10_000,
  keyGenerator: ipKey,
  store: new MongoRateLimitStore({ prefix: "login-slow" }),
});

export const refreshLimiter = createLimiter("refresh", env.RATE_LIMIT_REFRESH_MAX, { keyGenerator: ipKey });
export const scanLimiter = createLimiter("scan", env.RATE_LIMIT_SCAN_MAX, {
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : ipKey(req)),
});
export const uploadLimiter = createLimiter("upload", env.RATE_LIMIT_UPLOAD_MAX, {
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : ipKey(req)),
});
