import mongoose from "mongoose";
import multer from "multer";
import { getEnv } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

export function notFoundHandler(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.path} not found`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  const env = getEnv();
  let apiError;

  if (error instanceof ApiError) {
    apiError = error;
  } else if (error instanceof multer.MulterError) {
    apiError =
      error.code === "LIMIT_FILE_SIZE"
        ? new ApiError(413, "Image is too large. The limit is 5 MB.")
        : ApiError.badRequest("Upload rejected", { code: error.code });
  } else if (error?.type === "entity.too.large") {
    apiError = new ApiError(413, "Request body is too large");
  } else if (error?.type === "entity.parse.failed") {
    apiError = ApiError.badRequest("Malformed JSON body");
  } else if (error instanceof mongoose.Error.ValidationError) {
    apiError = ApiError.badRequest("Some fields are invalid", {
      code: "VALIDATION",
      details: Object.values(error.errors).map((item) => ({ location: "body", path: item.path, message: item.message })),
    });
  } else if (error instanceof mongoose.Error.CastError) {
    apiError = ApiError.badRequest("Invalid identifier");
  } else if (error?.code === 11000) {
    apiError = ApiError.conflict("A record with these details already exists", { code: "DUPLICATE" });
  } else {
    apiError = new ApiError(500, "Something went wrong on our side", { expose: false });
  }

  if (apiError.status >= 500) {
    req.log?.error({ err: error }, "Unhandled error");
  }

  const body = {
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details ? { details: apiError.details } : {}),
      requestId: req.id,
    },
  };
  if (!env.isProduction && apiError.status >= 500 && error?.stack) {
    body.error.stack = error.stack;
  }
  res.status(apiError.status).json(body);
}
