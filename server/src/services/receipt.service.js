import { nextCode } from "../models/Counter.js";
import { GoodsReceipt } from "../models/GoodsReceipt.js";
import { Material } from "../models/Material.js";
import { Yantra } from "../models/Yantra.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";
import { applyMovementInSession } from "./movement.service.js";

export async function createReceipt(data, ctx) {
  const { supplier = "", invoiceNo = "", notes = "", lines, idempotencyKey } = data;

  const result = await withTransaction(async (session) => {
    const existing = await GoodsReceipt.findOne({ idempotencyKey }).session(session).lean();
    if (existing) return { receipt: existing, replayed: true };

    const grnNumber = await nextCode("GRN", session);
    const shapedLines = [];

    for (const line of lines) {
      const Model = line.itemType === "Yantra" ? Yantra : Material;
      const item = await Model.findOne({ _id: line.itemId, archivedAt: null }, { name: 1, unit: 1, barcode: 1, costPrice: 1 })
        .session(session)
        .lean();
      if (!item) throw ApiError.notFound(`${line.itemType} not found`);

      await applyMovementInSession(
        session,
        {
          itemType: line.itemType,
          materialId: line.itemType === "Material" ? item._id : null,
          yantraId: line.itemType === "Yantra" ? item._id : null,
          type: "INBOUND",
          quantity: line.qty,
          refType: "GoodsReceipt",
          note: `GRN ${grnNumber}${supplier ? ` · ${supplier}` : ""}`,
          idempotencyKey: `${idempotencyKey}:${line.itemType}:${item._id}`,
        },
        ctx,
      );

      if (line.costPrice !== undefined && line.costPrice >= 0) {
        await Model.updateOne({ _id: item._id }, { $set: { costPrice: line.costPrice } }, { session });
      }

      shapedLines.push({
        itemType: line.itemType,
        itemId: item._id,
        barcode: item.barcode,
        name: item.name,
        unit: item.unit || "pcs",
        qty: line.qty,
        costPrice: line.costPrice ?? item.costPrice ?? 0,
        batchNo: line.batchNo ?? "",
      });
    }

    const [created] = await GoodsReceipt.create(
      [{ grnNumber, supplier, invoiceNo, notes, lines: shapedLines, receivedBy: ctx.user.id, idempotencyKey }],
      { session },
    );

    await audit(ctx, "receipt.create", "GoodsReceipt", created._id, { grnNumber, lines: shapedLines.length }, session);
    return { receipt: created.toObject(), replayed: false };
  });

  if (!result.replayed) invalidateDashboard();
  return { receipt: toId(result.receipt), replayed: result.replayed };
}

export async function listReceipts(query) {
  const filter = {};
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ grnNumber: pattern }, { supplier: pattern }, { invoiceNo: pattern }];
  }
  const paging = pageParams(query);
  const [items, total] = await Promise.all([
    GoodsReceipt.find(filter, { idempotencyKey: 0 })
      .sort({ createdAt: -1 })
      .skip(paging.skip)
      .limit(paging.limit)
      .populate({ path: "receivedBy", select: "name userId" })
      .lean(),
    GoodsReceipt.countDocuments(filter),
  ]);
  return pageResult(items.map(toId), total, paging);
}

export async function getReceipt(id) {
  const doc = await GoodsReceipt.findById(id, { idempotencyKey: 0 })
    .populate({ path: "receivedBy", select: "name userId" })
    .lean();
  if (!doc) throw ApiError.notFound("Goods receipt not found");
  return toId(doc);
}
