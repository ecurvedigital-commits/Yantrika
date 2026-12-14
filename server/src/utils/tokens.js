import crypto from "node:crypto";

/** 128-bit random token, URL-safe (22 chars). Used for QR codes. */
export function randomToken(bytes = 16) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;
