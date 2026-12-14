import crypto from "node:crypto";
import QRCode from "qrcode";
import { Material } from "../models/Material.js";
import { Order } from "../models/Order.js";
import { Yantra } from "../models/Yantra.js";
import { getEnv } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { randomToken } from "../utils/tokens.js";
import { audit } from "./audit.service.js";
import { toId } from "./context.js";
import { getMaterial } from "./material.service.js";
import { getOrder } from "./order.service.js";
import { expandBom } from "./yantra.service.js";

export const QR_MODELS = { material: Material, yantra: Yantra, order: Order };

/** The QR only ever encodes this URL: no stock, prices or other data. */
export function scanUrl(token) {
  return `${getEnv().APP_URL.replace(/\/$/, "")}/scan/${token}`;
}

async function findByToken(token) {
  for (const [type, Model] of Object.entries(QR_MODELS)) {
    const filter = type === "order" ? { qrToken: token } : { qrToken: token, archivedAt: null };
    const doc = await Model.findOne(filter, { _id: 1 }).lean();
    if (doc) return { type, id: String(doc._id) };
  }
  return null;
}

export async function resolveToken(token, ctx) {
  const match = await findByToken(token);
  if (!match) throw ApiError.notFound("This QR code is not recognised. It may have been replaced.");

  if (match.type === "material") {
    return { type: "material", material: await getMaterial(match.id) };
  }
  if (match.type === "yantra") {
    const yantra = await Yantra.findById(match.id, { code: 1, name: 1, category: 1, size: 1, description: 1, image: 1, materials: 1 }).lean();
    const [expanded] = await expandBom([yantra]);
    const orders = await Order.find({ yantraId: match.id }, { orderNumber: 1, quantity: 1, customer: 1, status: 1, createdAt: 1, materialsIssuedAt: 1 })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();
    return { type: "yantra", yantra: expanded, orders: orders.map(toId) };
  }
  const order = await getOrder(match.id);
  ctx.log?.debug?.({ type: match.type }, "QR resolved");
  return { type: "order", order };
}

async function tokenFor(entityType, id) {
  const Model = QR_MODELS[entityType];
  const filter = entityType === "order" ? { _id: id } : { _id: id, archivedAt: null };
  const doc = await Model.findOne(filter, { qrToken: 1 }).select("+qrToken").lean();
  if (!doc) throw ApiError.notFound("Item not found");
  return doc.qrToken;
}

export async function qrImage(entityType, id, format) {
  const token = await tokenFor(entityType, id);
  const url = scanUrl(token);
  const etag = `"${crypto.createHash("sha256").update(`${format}:${url}`).digest("base64url").slice(0, 27)}"`;
  const options = { errorCorrectionLevel: "M", margin: 2, color: { dark: "#0f172a", light: "#ffffff" } };
  if (format === "svg") {
    return { etag, contentType: "image/svg+xml", body: await QRCode.toString(url, { ...options, type: "svg" }) };
  }
  return { etag, contentType: "image/png", body: await QRCode.toBuffer(url, { ...options, type: "png", width: 512 }) };
}

/** Issues a new token so a leaked label stops working. */
export async function regenerateByEntity(entityType, id, ctx) {
  const Model = QR_MODELS[entityType];
  const token = randomToken();
  const doc = await Model.findOneAndUpdate({ _id: id }, { $set: { qrToken: token } }, { new: true }).lean();
  if (!doc) throw ApiError.notFound("Item not found");
  await audit(ctx, "qr.regenerate", Model.modelName, id);
  return { entityType, id, regenerated: true };
}

export async function regenerateByToken(token, ctx) {
  const match = await findByToken(token);
  if (!match) throw ApiError.notFound("This QR code is not recognised");
  return regenerateByEntity(match.type, match.id, ctx);
}
