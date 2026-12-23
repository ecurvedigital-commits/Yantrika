import mongoose from "mongoose";
import { Material } from "../models/Material.js";
import { StockMovement } from "../models/StockMovement.js";
import { Yantra } from "../models/Yantra.js";
import { ApiError } from "../utils/ApiError.js";
import { csvRow } from "../utils/csv.js";
import { pageParams, pageResult } from "../utils/pagination.js";
import { randomToken } from "../utils/tokens.js";
import { audit } from "./audit.service.js";
import { roundQty, toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";

const DECREASING = new Set(["OUTBOUND", "PRODUCTION_USE"]);

/**
 * Applies one stock change inside an existing transaction. Stock is updated
 * atomically with a conditional pipeline update so it can never go negative,
 * and the change is recorded in the append-only ledger.
 */
export async function applyMovementInSession(session, input, ctx) {
  const {
    itemType = input.yantraId ? "Yantra" : "Material",
    materialId = null,
    yantraId = null,
    type,
    quantity,
    refType = "Manual",
    refId = null,
    note = "",
    orderId = null,
    dealerId = null,
  } = input;

  const targetId = itemType === "Yantra" ? yantraId : materialId;
  if (!targetId) throw ApiError.badRequest("Target item ID is required");

  const idempotencyKey = input.idempotencyKey ?? `srv:${randomToken()}`;

  const existing = await StockMovement.findOne({ idempotencyKey }).session(session).lean();
  if (existing) {
    const existingTarget = itemType === "Yantra" ? existing.yantraId : existing.materialId;
    if (String(existingTarget) !== String(targetId) || existing.type !== type) {
      throw ApiError.conflict("This idempotency key was already used for a different request", {
        code: "IDEMPOTENCY_MISMATCH",
      });
    }
    return { movement: existing, replayed: true };
  }

  const magnitude = roundQty(Math.abs(quantity));
  if (!(magnitude > 0)) throw ApiError.badRequest("Quantity must be greater than zero");
  const delta = DECREASING.has(type) ? -magnitude : magnitude;

  const Model = itemType === "Yantra" ? Yantra : Material;
  const filter = { _id: targetId, archivedAt: null };
  if (delta < 0) filter.stock = { $gte: magnitude };

  const item = await Model.findOneAndUpdate(
    filter,
    [{ $set: { stock: { $round: [{ $add: [{ $ifNull: ["$stock", 0] }, delta] }, 4] } } }],
    { new: true, session, updatePipeline: true, projection: { name: 1, code: 1, barcode: 1, stock: 1, unit: 1 } },
  ).lean();

  if (!item) {
    const current = await Model.findOne({ _id: targetId, archivedAt: null }, { name: 1, stock: 1, unit: 1 })
      .session(session)
      .lean();
    if (!current) throw ApiError.notFound(`${itemType} not found`);
    const unit = current.unit ?? "pcs";
    throw ApiError.conflict(
      `Not enough ${current.name} in stock. Available: ${current.stock} ${unit}, requested: ${magnitude} ${unit}.`,
      {
        code: "INSUFFICIENT_STOCK",
        details: [{ itemType, itemId: String(targetId), name: current.name, available: current.stock, requested: magnitude, unit }],
      },
    );
  }

  const [movement] = await StockMovement.create(
    [
      {
        itemType,
        materialId: itemType === "Material" ? targetId : null,
        yantraId: itemType === "Yantra" ? targetId : null,
        type,
        quantity: delta,
        balanceAfter: item.stock,
        refType,
        refId,
        orderId,
        dealerId,
        note,
        performedBy: ctx.user.id,
        idempotencyKey,
      },
    ],
    { session },
  );

  await audit(
    ctx,
    `stock.${type.toLowerCase()}`,
    itemType,
    targetId,
    { quantity: delta, balanceAfter: item.stock, orderId, idempotencyKey },
    session,
  );
  return { movement: movement.toObject(), material: itemType === "Material" ? item : undefined, item, replayed: false };
}

/** Inbound / outbound from a scan or the materials page. */
export async function recordMovement(input, ctx) {
  const dealerId = input.dealerId ?? (ctx.user.role === "dealer" ? ctx.user.id : null);
  const result = await withTransaction((session) => applyMovementInSession(session, { ...input, dealerId }, ctx));
  if (!result.replayed) invalidateDashboard();
  const itemType = input.itemType ?? (input.yantraId ? "Yantra" : "Material");
  const targetId = itemType === "Yantra" ? input.yantraId : input.materialId;
  const Model = itemType === "Yantra" ? Yantra : Material;
  const item =
    result.item ??
    (await Model.findById(targetId, { name: 1, code: 1, barcode: 1, unit: 1, stock: 1 }).lean());
  return {
    movement: toId(result.movement),
    material: itemType === "Material" ? toId(item) : undefined,
    item: toId(item),
    replayed: result.replayed,
  };
}

/** Sets stock to an exact counted value (stock-take), recorded as an ADJUSTMENT. */
export async function adjustStock({ itemType = "Material", materialId, yantraId, newStock, note, idempotencyKey }, ctx) {
  const targetId = itemType === "Yantra" ? yantraId : materialId;
  const Model = itemType === "Yantra" ? Yantra : Material;

  const result = await withTransaction(async (session) => {
    const key = idempotencyKey ?? `srv:${randomToken()}`;
    const existing = await StockMovement.findOne({ idempotencyKey: key }).session(session).lean();
    if (existing) return { movement: existing, replayed: true };

    const current = await Model.findOne({ _id: targetId, archivedAt: null }, { stock: 1, name: 1, code: 1, unit: 1 })
      .session(session)
      .lean();
    if (!current) throw ApiError.notFound(`${itemType} not found`);
    const target = roundQty(newStock);
    const delta = roundQty(target - current.stock);
    if (delta === 0) throw ApiError.badRequest("Stock is already at that level");

    const updated = await Model.findOneAndUpdate(
      { _id: targetId },
      { $set: { stock: target } },
      { new: true, session, projection: { name: 1, code: 1, barcode: 1, unit: 1, stock: 1 } },
    ).lean();

    const [movement] = await StockMovement.create(
      [
        {
          itemType,
          materialId: itemType === "Material" ? targetId : null,
          yantraId: itemType === "Yantra" ? targetId : null,
          type: "ADJUSTMENT",
          quantity: delta,
          balanceAfter: target,
          refType: "Stocktake",
          note,
          performedBy: ctx.user.id,
          idempotencyKey: key,
        },
      ],
      { session },
    );
    await audit(ctx, "stock.adjustment", itemType, targetId, { from: current.stock, to: target }, session);
    return { movement: movement.toObject(), item: updated, replayed: false };
  });
  invalidateDashboard();
  return {
    movement: toId(result.movement),
    material: itemType === "Material" ? toId(result.item) : undefined,
    item: toId(result.item),
    replayed: result.replayed,
  };
}

function buildFilter({ materialId, yantraId, type, dealerId, orderId, performedBy, from, to }) {
  const filter = {};
  if (materialId) filter.materialId = new mongoose.Types.ObjectId(materialId);
  if (yantraId) filter.yantraId = new mongoose.Types.ObjectId(yantraId);
  if (type) filter.type = type;
  if (dealerId) filter.dealerId = new mongoose.Types.ObjectId(dealerId);
  if (orderId) filter.orderId = new mongoose.Types.ObjectId(orderId);
  if (performedBy) filter.performedBy = new mongoose.Types.ObjectId(performedBy);
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }
  return filter;
}

const POPULATE = [
  { path: "materialId", select: "name code barcode unit" },
  { path: "yantraId", select: "name code barcode" },
  { path: "performedBy", select: "name userId" },
  { path: "dealerId", select: "name userId" },
  { path: "orderId", select: "orderNumber" },
];

function shapeMovement(doc) {
  const { _id, materialId, yantraId, performedBy, dealerId, orderId, ...rest } = doc;
  const item = materialId
    ? { id: String(materialId._id), name: materialId.name, code: materialId.code, barcode: materialId.barcode, unit: materialId.unit }
    : yantraId
      ? { id: String(yantraId._id), name: yantraId.name, code: yantraId.code, barcode: yantraId.barcode, unit: "pcs" }
      : null;

  return {
    id: String(_id),
    ...rest,
    item,
    material: materialId ? item : null,
    yantra: yantraId ? item : null,
    performedBy: performedBy ? { id: String(performedBy._id), name: performedBy.name, userId: performedBy.userId } : null,
    dealer: dealerId ? { id: String(dealerId._id), name: dealerId.name, userId: dealerId.userId } : null,
    order: orderId ? { id: String(orderId._id), orderNumber: orderId.orderNumber } : null,
  };
}

export async function listMovements(query, ctx) {
  const scoped = ["dealer", "cashier"].includes(ctx.user.role) ? { ...query, performedBy: ctx.user.id } : query;
  const filter = buildFilter(scoped);
  const paging = pageParams(query);
  const [items, total] = await Promise.all([
    StockMovement.find(filter, { idempotencyKey: 0 })
      .sort({ createdAt: -1, _id: -1 })
      .skip(paging.skip)
      .limit(paging.limit)
      .populate(POPULATE)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);
  return pageResult(items.map(shapeMovement), total, paging);
}

export async function recentMovements(filter, limit = 10) {
  const items = await StockMovement.find(filter, { idempotencyKey: 0 })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate(POPULATE)
    .lean();
  return items.map(shapeMovement);
}

export const EXPORT_ROW_LIMIT = 50_000;

/** Streams movements as CSV without loading them all into memory. */
export async function streamMovementsCsv(query, res) {
  const cursor = StockMovement.find(buildFilter(query), { idempotencyKey: 0 })
    .sort({ createdAt: -1 })
    .limit(EXPORT_ROW_LIMIT)
    .populate(POPULATE)
    .lean()
    .cursor();

  res.write("\uFEFF");
  res.write(
    csvRow(["Date", "Type", "Item type", "Code", "Item", "Quantity", "Unit", "Balance after", "Order", "Dealer", "Performed by", "Note"]),
  );
  for await (const doc of cursor) {
    const row = shapeMovement(doc);
    res.write(
      csvRow([
        row.createdAt,
        row.type,
        row.itemType,
        row.item?.code,
        row.item?.name,
        row.quantity,
        row.item?.unit,
        row.balanceAfter,
        row.order?.orderNumber,
        row.dealer ? `${row.dealer.name} (${row.dealer.userId})` : "",
        row.performedBy ? `${row.performedBy.name} (${row.performedBy.userId})` : "",
        row.note,
      ]),
    );
  }
  res.end();
}

export async function deleteMovementHistory(id, ctx) {
  const deleted = await StockMovement.findByIdAndDelete(id).lean();
  if (!deleted) throw ApiError.notFound("Movement record not found");
  await audit(ctx, "movement.history_delete", "StockMovement", id, { type: deleted.type });
  invalidateDashboard();
  return { deletedCount: 1, message: "Deleted stock movement record." };
}

export async function deleteMovementsHistoryBulk(query, ctx) {
  const filter = query.all ? {} : buildFilter(query);
  if (!query.all && Object.keys(filter).length === 0) {
    throw ApiError.badRequest("Apply at least one filter or choose Delete All.");
  }
  const result = await StockMovement.deleteMany(filter);
  await audit(ctx, "movement.history_bulk_delete", "StockMovement", null, { all: Boolean(query.all), deletedCount: result.deletedCount });
  invalidateDashboard();
  return { deletedCount: result.deletedCount, message: `Deleted ${result.deletedCount} movement record(s).` };
}
