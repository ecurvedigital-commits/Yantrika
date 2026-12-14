import { Material } from "../models/Material.js";
import { Order, ACTIVE_STATUSES } from "../models/Order.js";
import { Yantra } from "../models/Yantra.js";
import { nextCode } from "../models/Counter.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult, sortSpec } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";
import { removeEntityImage, replaceEntityImage } from "./image.service.js";
import { nextInternalBarcode } from "./barcode.service.js";
import { detectBarcodeType, isValidEan13 } from "../utils/barcode.js";

const FIELDS = {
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
  createdAt: 1,
  updatedAt: 1,
};

/** Adds material name, unit and stock to each BOM line. */
export async function expandBom(yantras) {
  const ids = [...new Set(yantras.flatMap((yantra) => yantra.materials.map((item) => String(item.materialId))))];
  const materials = await Material.find({ _id: { $in: ids } }, { name: 1, code: 1, unit: 1, stock: 1, minimumStock: 1, specification: 1, image: 1 }).lean();
  const byId = new Map(materials.map((material) => [String(material._id), material]));
  return yantras.map((yantra) => ({
    ...toId(yantra),
    materials: yantra.materials.map((item) => {
      const material = byId.get(String(item.materialId));
      return {
        materialId: String(item.materialId),
        quantity: item.quantity,
        code: material?.code ?? "",
        name: material?.name ?? "Unknown material",
        unit: material?.unit ?? "",
        stock: material?.stock ?? 0,
        minimumStock: material?.minimumStock ?? 0,
        specification: material?.specification ?? "",
      };
    }),
  }));
}

async function assertMaterialsExist(components, session) {
  const ids = components.map((item) => item.materialId);
  const count = await Material.countDocuments({ _id: { $in: ids }, archivedAt: null }).session(session ?? null);
  if (count !== new Set(ids).size) throw ApiError.badRequest("One or more BOM materials do not exist");
}

export async function listYantras(query) {
  const filter = { archivedAt: null };
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ name: pattern }, { code: pattern }, { category: pattern }, { description: pattern }];
  }
  if (query.category) filter.category = query.category;
  const paging = pageParams(query);
  const [items, total] = await Promise.all([
    Yantra.find(filter, FIELDS).sort(sortSpec(query.sort, ["name", "code", "createdAt"], "name")).skip(paging.skip).limit(paging.limit).lean(),
    Yantra.countDocuments(filter),
  ]);
  return pageResult(await expandBom(items), total, paging);
}

export async function getYantra(id) {
  const yantra = await Yantra.findOne({ _id: id, archivedAt: null }, FIELDS).lean();
  if (!yantra) throw ApiError.notFound("Yantra not found");
  const [expanded] = await expandBom([yantra]);
  return expanded;
}

export async function createYantra(data, ctx) {
  const { barcode: rawBarcode, ...fields } = data;
  if (rawBarcode && /^\d{13}$/.test(rawBarcode) && !isValidEan13(rawBarcode)) {
    throw ApiError.badRequest("Invalid EAN-13 check digit");
  }
  const yantra = await withTransaction(async (session) => {
    await assertMaterialsExist(data.materials, session);
    const code = await nextCode("YTR", session);
    const bc = rawBarcode
      ? { barcode: rawBarcode.trim(), barcodeType: detectBarcodeType(rawBarcode.trim()) }
      : await nextInternalBarcode("PRD", "CODE128", session);
    const [created] = await Yantra.create([{ ...fields, code, ...bc }], { session });
    await audit(ctx, "yantra.create", "Yantra", created._id, { code }, session);
    return created;
  });
  invalidateDashboard();
  return getYantra(String(yantra._id));
}

export async function updateYantra(id, data, ctx) {
  if (data.materials) await assertMaterialsExist(data.materials);
  const yantra = await Yantra.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: data }, { new: true, runValidators: true }).lean();
  if (!yantra) throw ApiError.notFound("Yantra not found");
  await audit(ctx, "yantra.update", "Yantra", id, { fields: Object.keys(data) });
  invalidateDashboard();
  return getYantra(id);
}

export async function archiveYantra(id, ctx) {
  const active = await Order.exists({ yantraId: id, status: { $in: ACTIVE_STATUSES } });
  if (active) throw ApiError.conflict("This yantra has open orders. Complete or cancel them first.");
  const yantra = await Yantra.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: { archivedAt: new Date() } }).lean();
  if (!yantra) throw ApiError.notFound("Yantra not found");
  await audit(ctx, "yantra.archive", "Yantra", id);
  invalidateDashboard();
}

export async function setYantraImage(id, file, ctx) {
  const imageId = await replaceEntityImage(Yantra, id, file, ctx);
  await audit(ctx, "yantra.image", "Yantra", id);
  return { image: imageId };
}

export async function deleteYantraImage(id, ctx) {
  await removeEntityImage(Yantra, id);
  await audit(ctx, "yantra.image_remove", "Yantra", id);
}
