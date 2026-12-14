import { ApiError } from "../utils/ApiError.js";

/**
 * Validates params, query and body with strict zod schemas. Parsed (and
 * coerced) values replace the raw input so handlers only see clean data.
 */
export function validate({ params, query, body } = {}) {
  return (req, res, next) => {
    const issues = [];
    const run = (schema, value, location) => {
      if (!schema) return value;
      const result = schema.safeParse(value ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          issues.push({ location, path: issue.path.join("."), message: issue.message });
        }
        return value;
      }
      return result.data;
    };

    const parsedParams = run(params, req.params, "params");
    const parsedQuery = run(query, req.query, "query");
    const parsedBody = run(body, req.body, "body");

    if (issues.length) {
      return next(ApiError.badRequest("Some fields are invalid", { code: "VALIDATION", details: issues }));
    }

    req.validated = { params: parsedParams, query: parsedQuery, body: parsedBody };
    next();
  };
}
