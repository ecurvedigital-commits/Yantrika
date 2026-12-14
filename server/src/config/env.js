import { z } from "zod";

const WEAK_SECRET_PATTERN = /change[-_ ]?me|secret|password|example|123456/i;

const strongSecret = (name) =>
  z
    .string({ error: `${name} is required` })
    .min(32, `${name} must be at least 32 characters`)
    .refine((value) => !WEAK_SECRET_PATTERN.test(value), {
      message: `${name} looks like a placeholder; generate a random value`,
    });

const csv = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

const bool = (fallback) =>
  z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((value) => (value === undefined ? fallback : value === "true" || value === "1"));

const int = (fallback) => z.coerce.number().int().positive().default(fallback);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: int(4050),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, "MONGODB_URI must be a MongoDB connection string"),
  MONGODB_MAX_POOL_SIZE: int(20),
  JWT_ACCESS_SECRET: strongSecret("JWT_ACCESS_SECRET"),
  JWT_ACCESS_TTL_SECONDS: int(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: int(7),
  CORS_ORIGINS: csv,
  APP_URL: z.url().default("http://localhost:5173"),
  COOKIE_SECURE: bool(true),
  COOKIE_SAMESITE: z.enum(["strict", "lax", "none"]).default("strict"),
  TRUST_PROXY: z.string().default("loopback"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  REQUEST_TIMEOUT_MS: int(30_000),
  RATE_LIMIT_WINDOW_MINUTES: int(15),
  RATE_LIMIT_GLOBAL_MAX: int(600),
  RATE_LIMIT_LOGIN_MAX: int(10),
  RATE_LIMIT_LOGIN_ACCOUNT_MAX: int(5),
  RATE_LIMIT_REFRESH_MAX: int(10),
  RATE_LIMIT_SCAN_MAX: int(120),
  RATE_LIMIT_UPLOAD_MAX: int(30),
  LOGIN_MAX_ATTEMPTS: int(5),
  LOGIN_LOCK_MINUTES: int(15),
  BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(12),
  DASHBOARD_CACHE_SECONDS: int(15),
});

function parseTrustProxy(value) {
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

export function loadEnv(source = process.env) {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }

  const env = result.data;
  if (env.NODE_ENV === "production") {
    if (!env.COOKIE_SECURE) throw new Error("COOKIE_SECURE must be true in production");
    if (env.CORS_ORIGINS.length === 0) throw new Error("CORS_ORIGINS must be set in production");
  }

  return Object.freeze({
    ...env,
    TRUST_PROXY: parseTrustProxy(env.TRUST_PROXY),
    isProduction: env.NODE_ENV === "production",
    isTest: env.NODE_ENV === "test",
  });
}

let cached;
export function getEnv() {
  if (!cached) cached = loadEnv();
  return cached;
}

export function setEnvForTests(overrides) {
  cached = loadEnv({ ...process.env, ...overrides });
  return cached;
}
