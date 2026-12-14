import crypto from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import mongoose from "mongoose";
import sharp from "sharp";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../config/logger.js";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const MAX_DIMENSION = 1600;

sharp.cache(false);

function bucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "images" });
}

/**
 * Verifies the real file type from magic bytes (the declared MIME type is not
 * trusted), then re-encodes to WebP: EXIF/metadata stripped, max 1600px.
 */
export async function processImage(buffer) {
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_MIME.has(detected.mime)) {
    throw new ApiError(415, "The file is not a supported image (JPEG, PNG, WebP or AVIF)");
  }
  try {
    return await sharp(buffer, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new ApiError(415, "The image could not be processed");
  }
}

export async function storeImage(buffer, metadata) {
  const webp = await processImage(buffer);
  const filename = `${crypto.randomUUID()}.webp`;
  return new Promise((resolve, reject) => {
    const upload = bucket().openUploadStream(filename, { metadata: { ...metadata, contentType: "image/webp" } });
    upload.once("error", reject);
    upload.once("finish", () => resolve(upload.id));
    upload.end(webp);
  });
}

export async function deleteImage(id) {
  if (!id) return;
  try {
    await bucket().delete(new mongoose.Types.ObjectId(String(id)));
  } catch (error) {
    logger.warn({ err: error, imageId: String(id) }, "Old image could not be deleted");
  }
}

/** Streams an image with strong caching (ids change whenever an image is replaced). */
export async function sendImage(id, req, res) {
  const objectId = new mongoose.Types.ObjectId(id);
  const [file] = await bucket().find({ _id: objectId }).limit(1).toArray();
  if (!file) throw ApiError.notFound("Image not found");

  const etag = `"${id}"`;
  res.set({
    "Content-Type": "image/webp",
    "Cache-Control": "private, max-age=31536000, immutable",
    ETag: etag,
    "Content-Disposition": "inline",
    "Cross-Origin-Resource-Policy": "same-site",
  });
  if (req.get("if-none-match") === etag) return res.status(304).end();

  res.set("Content-Length", String(file.length));
  bucket()
    .openDownloadStream(objectId)
    .on("error", () => res.destroy())
    .pipe(res);
}

/** Uploads a new image for an entity and removes the previous one. */
export async function replaceEntityImage(Model, entityId, file, ctx) {
  if (!file) throw ApiError.badRequest("Choose an image to upload");
  const entity = await Model.findOne({ _id: entityId, archivedAt: null }, { image: 1 }).lean();
  if (!entity) throw ApiError.notFound(`${Model.modelName} not found`);

  const newId = await storeImage(file.buffer, { entity: Model.modelName, entityId: String(entityId), uploadedBy: ctx.user.id });
  const updated = await Model.findOneAndUpdate({ _id: entityId, archivedAt: null }, { $set: { image: newId } }, { new: false, projection: { image: 1 } }).lean();
  if (!updated) {
    await deleteImage(newId);
    throw ApiError.notFound(`${Model.modelName} not found`);
  }
  await deleteImage(updated.image);
  return String(newId);
}

export async function removeEntityImage(Model, entityId) {
  const previous = await Model.findOneAndUpdate({ _id: entityId, archivedAt: null }, { $set: { image: null } }, { new: false, projection: { image: 1 } }).lean();
  if (!previous) throw ApiError.notFound(`${Model.modelName} not found`);
  await deleteImage(previous.image);
}
