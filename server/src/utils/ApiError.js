export class ApiError extends Error {
  constructor(status, message, { code, details, expose = true } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code ?? defaultCode(status);
    this.details = details;
    this.expose = expose;
  }

  static badRequest(message = "Bad request", options) {
    return new ApiError(400, message, options);
  }
  static unauthorized(message = "Authentication required", options) {
    return new ApiError(401, message, options);
  }
  static forbidden(message = "You do not have permission to do that", options) {
    return new ApiError(403, message, options);
  }
  static notFound(message = "Not found", options) {
    return new ApiError(404, message, options);
  }
  static conflict(message = "Conflict", options) {
    return new ApiError(409, message, options);
  }
}

function defaultCode(status) {
  return (
    {
      400: "BAD_REQUEST",
      401: "UNAUTHORIZED",
      403: "FORBIDDEN",
      404: "NOT_FOUND",
      409: "CONFLICT",
      413: "PAYLOAD_TOO_LARGE",
      415: "UNSUPPORTED_MEDIA_TYPE",
      422: "UNPROCESSABLE",
      429: "TOO_MANY_REQUESTS",
    }[status] ?? "INTERNAL_ERROR"
  );
}
