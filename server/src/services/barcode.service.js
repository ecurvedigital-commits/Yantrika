import bwipjs from "bwip-js";
import { nextCode } from "../models/Counter.js";
import { Material } from "../models/Material.js";
import { Order } from "../models/Order.js";
import { Sale } from "../models/Sale.js";
import { Yantra } from "../models/Yantra.js";
import { ApiError } from "../utils/ApiError.js";
import { detectBarcodeType, generateCode128, generateInternalEan13, isValidEan13 } from "../utils/barcode.js";
import { audit } from "./audit.service.js";
import { toId } from "./context.js";
import { recentMovements } from "./movement.service.js";
import { getOrder } from "./order.service.js";
import { getPlannedDemand } from "./planning.service.js";
import { expandBom } from "./yantra.service.js";

const BARCODE_MAT_FIELDS = {
  code: 1,
  sku: 1,
  barcode: 1,
  barcodeType: 1,
  name: 1,
  category: 1,
  specification: 1,
  unit: 1,
  sellingPrice: 1,
  costPrice: 1,
  taxPercent: 1,
  stock: 1,
  minimumStock: 1,
  warehouse: 1,
  image: 1,
};

const BARCODE_YTR_FIELDS = {
  code: 1,
  sku: 1,
  barcode: 1,
  barcodeType: 1,
  name: 1,
  category: 1,
  size: 1,
  description: 1,
  sellingPrice: 1,
  costPrice: 1,
  taxPercent: 1,
  stock: 1,
  image: 1,
  materials: 1,
};

async function ensureBarcodeAvailable(barcode, excludeId) {
  const matFilter = { barcode };
  const ytrFilter = { barcode };
  const ordFilter = { barcode };
  if (excludeId) {
    matFilter._id = { $ne: excludeId };
    ytrFilter._id = { $ne: excludeId };
    ordFilter._id = { $ne: excludeId };
  }
  const [m, y, o] = await Promise.all([
    Material.exists(matFilter),
    Yantra.exists(ytrFilter),
    Order.exists(ordFilter),
  ]);
  if (m || y || o) {
    throw ApiError.conflict(`Barcode "${barcode}" is already assigned to another item.`, {
      code: "BARCODE_DUPLICATE",
    });
  }
}

export async function nextInternalBarcode(kind, format = "CODE128", session) {
  const counterKey = format === "EAN13" ? "BC_EAN13" : `BC_${kind}`;
  const seqStr = await nextCode(counterKey, session);
  const seq = Number(seqStr.split("-").pop());
  return format === "EAN13"
    ? { barcode: generateInternalEan13(seq), barcodeType: "EAN13" }
    : { barcode: generateCode128(kind, seq), barcodeType: "CODE128" };
}

/** Fast indexed lookup by barcode, checking MAT-/PRD- prefixes first. */
export async function resolveBarcode(rawCode) {
  const code = rawCode.trim();
  const upper = code.toUpperCase();

  let material = null;
  let yantra = null;
  let order = null;

  if (upper.startsWith("MAT-")) {
    material = await Material.findOne({ barcode: code, archivedAt: null }, BARCODE_MAT_FIELDS).lean();
  } else if (upper.startsWith("PRD-")) {
    yantra = await Yantra.findOne({ barcode: code, archivedAt: null }, BARCODE_YTR_FIELDS).lean();
  }

  if (!material && !yantra) {
    [material, yantra, order] = await Promise.all([
      Material.findOne({ barcode: code, archivedAt: null }, BARCODE_MAT_FIELDS).lean(),
      Yantra.findOne({ barcode: code, archivedAt: null }, BARCODE_YTR_FIELDS).lean(),
      Order.findOne({ barcode: code }, { _id: 1 }).lean(),
    ]);
  }

  if (material) {
    const [demand, movements, usedIn] = await Promise.all([
      getPlannedDemand(),
      recentMovements({ materialId: material._id }, 10),
      Yantra.find({ archivedAt: null, "materials.materialId": material._id }, { name: 1, code: 1 }).lean(),
    ]);
    return {
      type: "material",
      itemType: "Material",
      item: {
        ...toId(material),
        plannedDemand: demand[String(material._id)] ?? 0,
        recentMovements: movements,
        usedIn: usedIn.map(toId),
      },
    };
  }

  if (yantra) {
    const [[expanded], orders, movements] = await Promise.all([
      expandBom([yantra]),
      Order.find({ yantraId: yantra._id }, { orderNumber: 1, quantity: 1, customer: 1, status: 1, createdAt: 1 })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      recentMovements({ yantraId: yantra._id }, 10),
    ]);
    return {
      type: "yantra",
      itemType: "Yantra",
      item: { ...expanded, orders: orders.map(toId), recentMovements: movements },
    };
  }

  if (order) {
    return {
      type: "order",
      itemType: "Order",
      item: await getOrder(String(order._id)),
    };
  }

  throw ApiError.notFound(`Barcode "${code}" was not found`, { code: "BARCODE_NOT_FOUND" });
}

export async function assignBarcode({ itemType, itemId, barcode }, ctx) {
  const trimmed = barcode.trim();
  if (/^\d{13}$/.test(trimmed) && !isValidEan13(trimmed)) {
    throw ApiError.badRequest("Invalid EAN-13 check digit. Verify the 13-digit barcode.");
  }
  await ensureBarcodeAvailable(trimmed, itemId);
  const barcodeType = detectBarcodeType(trimmed);
  const Model = itemType === "Material" ? Material : Yantra;
  const updated = await Model.findOneAndUpdate(
    { _id: itemId, archivedAt: null },
    { $set: { barcode: trimmed, barcodeType } },
    { new: true, projection: { code: 1, name: 1, barcode: 1, barcodeType: 1 } },
  ).lean();
  if (!updated) throw ApiError.notFound(`${itemType} not found`);
  await audit(ctx, "barcode.assign", itemType, itemId, { barcode: trimmed, barcodeType });
  return toId(updated);
}

export async function generateItemBarcode({ itemType, itemId, format = "CODE128" }, ctx) {
  const Model = itemType === "Material" ? Material : Yantra;
  const kind = itemType === "Material" ? "MAT" : "PRD";
  const { barcode, barcodeType } = await nextInternalBarcode(kind, format);
  const updated = await Model.findOneAndUpdate(
    { _id: itemId, archivedAt: null },
    { $set: { barcode, barcodeType } },
    { new: true, projection: { code: 1, name: 1, barcode: 1, barcodeType: 1 } },
  ).lean();
  if (!updated) throw ApiError.notFound(`${itemType} not found`);
  await audit(ctx, "barcode.generate", itemType, itemId, { barcode, barcodeType });
  return toId(updated);
}

export async function renderBarcodeImage({ itemType, id, format = "svg" }) {
  let doc;
  if (itemType === "material") doc = await Material.findOne({ _id: id, archivedAt: null }, { barcode: 1, barcodeType: 1 }).lean();
  else if (itemType === "yantra") doc = await Yantra.findOne({ _id: id, archivedAt: null }, { barcode: 1, barcodeType: 1 }).lean();
  else if (itemType === "order") doc = await Order.findById(id, { barcode: 1, orderNumber: 1 }).lean();
  else if (itemType === "sale") doc = await Sale.findById(id, { invoiceNumber: 1 }).lean();

  if (!doc) throw ApiError.notFound("Item not found");
  const text = doc.barcode || doc.orderNumber || doc.invoiceNumber;
  const bcid = doc.barcodeType === "EAN13" && isValidEan13(text) ? "ean13" : "code128";

  const opts = {
    bcid,
    text,
    scale: 3,
    height: 12,
    includetext: true,
    textxalign: "center",
    backgroundcolor: "ffffff",
  };

  if (format === "svg") {
    return { contentType: "image/svg+xml", body: bwipjs.toSVG(opts) };
  }
  return { contentType: "image/png", body: await bwipjs.toBuffer(opts) };
}
