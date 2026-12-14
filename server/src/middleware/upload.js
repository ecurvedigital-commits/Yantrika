import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const DECLARED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

/** Memory storage only; the bytes are verified and re-encoded before storage. */
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0, parts: 2 },
  fileFilter(req, file, callback) {
    if (!DECLARED_TYPES.has(file.mimetype)) {
      return callback(new ApiError(415, "Only JPEG, PNG, WebP or AVIF images are allowed"));
    }
    callback(null, true);
  },
}).single("image");
