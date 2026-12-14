import fs from "node:fs";
import path from "node:path";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { getEnv } from "./config/env.js";
import * as systemController from "./controllers/system.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "./middleware/auth.js";
import { csrfProtection } from "./middleware/csrf.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { globalLimiter } from "./middleware/rateLimit.js";
import { requestLogger, requestTimeout } from "./middleware/requestContext.js";
import { noSqlInjection, parameterPollution, writableQuery } from "./middleware/sanitize.js";
import { validate } from "./middleware/validate.js";
import v1Routes from "./routes/index.js";
import { ApiError } from "./utils/ApiError.js";
import { idParamSchema } from "./validators/schemas.js";

export function createApp() {
  const env = getEnv();
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(requestLogger);
  app.use(requestTimeout(env.REQUEST_TIMEOUT_MS));

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", "data:"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: env.isProduction ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      frameguard: { action: "deny" },
      noSniff: true,
    }),
  );

  const allowList = new Set(env.CORS_ORIGINS);
  const localDevOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowList.has(origin)) return callback(null, true);
        if (!env.isProduction && localDevOrigin.test(origin)) return callback(null, true);
        return callback(ApiError.forbidden("Origin not allowed by CORS", { code: "CORS_DENIED" }));
      },
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-Id"],
      maxAge: 600,
    }),
  );

  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: "100kb" }));
  app.use(writableQuery);
  app.use(noSqlInjection);
  app.use(parameterPollution);

  app.use(globalLimiter);

  app.get("/api/health", systemController.health);
  app.get("/api/ready", systemController.ready);

  app.get(
    "/api/images/:id",
    authenticate,
    authorize(...ROLE_GROUPS.everyone),
    validate({ params: idParamSchema }),
    systemController.getImage,
  );

  const CSRF_EXEMPT = new Set(["/auth/login", "/auth/refresh"]);
  app.use("/api/v1", (req, res, next) => {
    if (CSRF_EXEMPT.has(req.path)) return next();
    return csrfProtection(req, res, next);
  });
  app.use("/api/v1", v1Routes);

  const clientDist = path.resolve(import.meta.dirname, "../../client/dist");
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: "1y", index: false }));
    app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
      res.set("Cache-Control", "no-store");
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
