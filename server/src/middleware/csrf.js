import { getEnv } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { randomToken, safeEqual } from "../utils/tokens.js";

export const CSRF_COOKIE = "yk_csrf";
export const CSRF_HEADER = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function issueCsrfToken(res) {
  const env = getEnv();
  const token = randomToken(32);
  // Readable by the SPA (double-submit pattern); SameSite=Strict blocks cross-site sends.
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });
  return token;
}

/** Double-submit cookie check for every state-changing request. */
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get(CSRF_HEADER);
  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    return next(new ApiError(403, "Security token missing or invalid. Refresh the page and try again.", { code: "CSRF" }));
  }
  next();
}
