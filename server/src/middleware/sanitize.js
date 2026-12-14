import mongoSanitize from "express-mongo-sanitize";
import hpp from "hpp";

/**
 * Express 5 exposes req.query as a read-only getter. Materialise it once so
 * express-mongo-sanitize and hpp (written for Express 4) can rewrite it.
 */
export function writableQuery(req, res, next) {
  const query = req.query;
  Object.defineProperty(req, "query", { value: { ...query }, writable: true, configurable: true, enumerable: true });
  next();
}

export const noSqlInjection = mongoSanitize({ replaceWith: "_", allowDots: false });

export const parameterPollution = hpp();
