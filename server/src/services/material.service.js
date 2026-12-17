import mongoose from "mongoose";
import { Material } from "../models/Material.js";
import { Yantra } from "../models/Yantra.js";
import { StockMovement } from "../models/StockMovement.js";
import { GoodsReceipt } from "../models/GoodsReceipt.js";
import { Sale } from "../models/Sale.js";
import { nextCode } from "../models/Counter.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult, sortSpec } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";
import { applyMovementInSession, recentMovements } from "./movement.service.js";
import { getPlannedDemand } from "./planning.service.js";
import { removeEntityImage, replaceEntityImage } from "./image.service.js";
import { nextInternalBarcode } from "./barcode.service.js";
import { detectBarcodeType, isValidEan13 } from "../utils/barcode.js";

const LIST_FIELDS = {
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
  openingStock: 1,
  minimumStock: 1,
  warehouse: 1,
  image: 1,
  archivedAt: 1,
  createdAt: 1,
  updatedAt: 1,
};

export async function listMaterials(query) {
  const filter = { archivedAt: query.archived ? { $ne: null } : null };
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ name: pattern }, { code: pattern }, { specification: pattern }, { category: pattern }, { warehouse: pattern }];
  }
  if (query.category) filter.category = query.category;
  if (query.warehouse) filter.warehouse = query.warehouse;
  if (query.lowStock) filter.$expr = { $lte: ["$stock", "$minimumStock"] };

  const paging = pageParams(query);
  const [items, total, demand] = await Promise.all([
    Material.find(filter, LIST_FIELDS)
      .sort(sortSpec(query.sort, ["name", "code", "stock", "createdAt", "category"], "name"))
      .skip(paging.skip)
      .limit(paging.limit)
      .lean(),
    Material.countDocuments(filter),
    getPlannedDemand(),
  ]);
  return pageResult(
    items.map((item) => ({ ...toId(item), plannedDemand: demand[String(item._id)] ?? 0 })),
    total,
    paging,
  );
}

export async function getMaterial(id) {
  const material = await Material.findOne({ _id: id, archivedAt: null }, LIST_FIELDS).lean();
  if (!material) throw ApiError.notFound("Material not found");
  const [demand, movements, usedIn] = await Promise.all([
    getPlannedDemand(),
    recentMovements({ materialId: material._id }, 10),
    Yantra.find({ archivedAt: null, "materials.materialId": material._id }, { name: 1, code: 1 }).lean(),
  ]);
  return {
    ...toId(material),
    plannedDemand: demand[id] ?? 0,
    recentMovements: movements,
    usedIn: usedIn.map(toId),
  };
}

export async function createMaterial(data, ctx) {
  const { stock = 0, barcode: rawBarcode, note = "", ...fields } = data;
  if (rawBarcode && /^\d{13}$/.test(rawBarcode) && !isValidEan13(rawBarcode)) {
    throw ApiError.badRequest("Invalid EAN-13 check digit");
  }
  const material = await withTransaction(async (session) => {
    const code = await nextCode("MAT", session);
    const bc = rawBarcode
      ? { barcode: rawBarcode.trim(), barcodeType: detectBarcodeType(rawBarcode.trim()) }
      : await nextInternalBarcode("MAT", "CODE128", session);
    const [created] = await Material.create([{ ...fields, code, ...bc, stock: 0, openingStock: stock }], { session });
    if (stock > 0) {
      await applyMovementInSession(
        session,
        { materialId: created._id, type: "INBOUND", quantity: stock, note: note || "Opening stock" },
        ctx,
      );
    }
    await audit(ctx, "material.create", "Material", created._id, { code }, session);
    return created;
  });
  invalidateDashboard();
  return getMaterial(String(material._id));
}

export async function updateMaterial(id, data, ctx) {
  const safeData = { ...data };
  delete safeData.stock;
  delete safeData.openingStock;
  const material = await Material.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: safeData }, { new: true, runValidators: true, projection: LIST_FIELDS }).lean();
  if (!material) throw ApiError.notFound("Material not found");
  await audit(ctx, "material.update", "Material", id, { fields: Object.keys(safeData) });
  invalidateDashboard();
  return toId(material);
}

export async function archiveMaterial(id, ctx) {
  const CustomerOrder = mongoose.models.CustomerOrder;
  const checks = [
    Yantra.exists({ "materials.materialId": id }),
    StockMovement.exists({ materialId: id }),
    GoodsReceipt.exists({ "lines.itemId": id, "lines.itemType": "Material" }),
    Sale.exists({ "lines.itemId": id, "lines.itemType": "Material" }),
  ];
  if (CustomerOrder) checks.push(CustomerOrder.exists({ "items.material": id }));
  const used = (await Promise.all(checks)).some(Boolean);

  if (used) {
    const material = await Material.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: { archivedAt: new Date() } }, { new: true, projection: LIST_FIELDS }).lean();
    if (!material) throw ApiError.notFound("Material not found");
    await audit(ctx, "material.archive", "Material", id);
    invalidateDashboard();
    return { action: "archived", material: toId(material), message: "Material is used in records, so it was archived." };
  }

  const deleted = await Material.findOneAndDelete({ _id: id }).lean();
  if (!deleted) throw ApiError.notFound("Material not found");
  await audit(ctx, "material.delete", "Material", id, { code: deleted.code });
  invalidateDashboard();
  return { action: "deleted", message: "Material deleted permanently." };
}

export async function restoreMaterial(id, ctx) {
  const material = await Material.findOneAndUpdate({ _id: id, archivedAt: { $ne: null } }, { $set: { archivedAt: null } }, { new: true, projection: LIST_FIELDS }).lean();
  if (!material) throw ApiError.notFound("Archived material not found");
  await audit(ctx, "material.restore", "Material", id);
  invalidateDashboard();
  return toId(material);
}

export async function setMaterialImage(id, file, ctx) {
  const imageId = await replaceEntityImage(Material, id, file, ctx);
  await audit(ctx, "material.image", "Material", id);
  return { image: imageId };
}

export async function deleteMaterialImage(id, ctx) {
  await removeEntityImage(Material, id);
  await audit(ctx, "material.image_remove", "Material", id);
}
