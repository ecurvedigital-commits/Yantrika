import { nextCode } from "../models/Counter.js";
import { Sale } from "../models/Sale.js";
import { Yantra } from "../models/Yantra.js";
import { ApiError } from "../utils/ApiError.js";
import { csvRow } from "../utils/csv.js";
import { escapeRegex, pageParams, pageResult } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { roundQty, toId, withTransaction } from "./context.js";
import { invalidateDashboard } from "./dashboard.service.js";
import { applyMovementInSession } from "./movement.service.js";

const money = (v) => Math.round(v * 100) / 100;

export async function createSale(data, ctx) {
  const { customerName = "Walk-in Customer", customerPhone = "", discount = 0, lines, idempotencyKey } = data;

  const result = await withTransaction(async (session) => {
    const existing = await Sale.findOne({ idempotencyKey }).session(session).lean();
    if (existing) return { sale: existing, replayed: true };

    const invoiceNumber = await nextCode("INV", session);
    const shapedLines = [];
    let subtotal = 0;
    let taxTotal = 0;

    for (const line of lines) {
      if (line.itemType !== "Yantra") {
        throw ApiError.badRequest("Raw materials cannot be sold in POS. Only finished products (Yantras) can be sold.");
      }
      const item = await Yantra.findOne(
        { _id: line.itemId, archivedAt: null },
        { name: 1, barcode: 1, sellingPrice: 1, taxPercent: 1 },
      )
        .session(session)
        .lean();
      if (!item) throw ApiError.notFound("Product not found");

      await applyMovementInSession(
        session,
        {
          itemType: "Yantra",
          yantraId: item._id,
          type: "OUTBOUND",
          quantity: line.qty,
          refType: "Sale",
          note: `Sale ${invoiceNumber}`,
          idempotencyKey: `${idempotencyKey}:Yantra:${item._id}`,
        },
        ctx,
      );

      const unitPrice = item.sellingPrice ?? 0;
      const taxPercent = item.taxPercent ?? 0;
      const lineSubtotal = money(unitPrice * line.qty);
      const lineTax = money((lineSubtotal * taxPercent) / 100);
      const lineTotal = money(lineSubtotal + lineTax);
      subtotal = money(subtotal + lineSubtotal);
      taxTotal = money(taxTotal + lineTax);

      shapedLines.push({
        itemType: line.itemType,
        itemId: item._id,
        barcode: item.barcode,
        name: item.name,
        unit: item.unit || "pcs",
        qty: roundQty(line.qty),
        unitPrice,
        taxPercent,
        lineSubtotal,
        lineTax,
        lineTotal,
      });
    }

    const safeDiscount = Math.min(money(discount), money(subtotal + taxTotal));
    const grandTotal = money(Math.max(0, subtotal + taxTotal - safeDiscount));

    const [created] = await Sale.create(
      [
        {
          invoiceNumber,
          barcode: invoiceNumber,
          customerName,
          customerPhone,
          lines: shapedLines,
          subtotal,
          taxTotal,
          discount: safeDiscount,
          grandTotal,
          status: "COMPLETED",
          soldBy: ctx.user.id,
          idempotencyKey,
        },
      ],
      { session },
    );

    await audit(ctx, "sale.create", "Sale", created._id, { invoiceNumber, grandTotal }, session);
    return { sale: created.toObject(), replayed: false };
  });

  if (!result.replayed) invalidateDashboard();
  return { sale: toId(result.sale), replayed: result.replayed };
}

export async function voidSale(id, reason = "Customer return", ctx) {
  const sale = await withTransaction(async (session) => {
    const existing = await Sale.findById(id).session(session).lean();
    if (!existing) throw ApiError.notFound("Invoice not found");
    if (existing.status === "VOIDED") throw ApiError.conflict("This invoice is already voided");

    for (const line of existing.lines) {
      await applyMovementInSession(
        session,
        {
          itemType: line.itemType,
          materialId: line.itemType === "Material" ? line.itemId : null,
          yantraId: line.itemType === "Yantra" ? line.itemId : null,
          type: "RETURN",
          quantity: line.qty,
          refType: "Sale",
          refId: existing._id,
          note: `Void ${existing.invoiceNumber}: ${reason}`,
          idempotencyKey: `void:${existing._id}:${line.itemType}:${line.itemId}`,
        },
        ctx,
      );
    }

    const updated = await Sale.findOneAndUpdate(
      { _id: id, status: "COMPLETED" },
      { $set: { status: "VOIDED", voidedBy: ctx.user.id, voidedAt: new Date(), voidReason: reason } },
      { new: true, session },
    ).lean();
    if (!updated) throw ApiError.conflict("Sale was modified concurrently");

    await audit(ctx, "sale.void", "Sale", id, { invoiceNumber: existing.invoiceNumber, reason }, session);
    return updated;
  });

  invalidateDashboard();
  return toId(sale);
}

function buildSaleFilter(query = {}) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ invoiceNumber: pattern }, { customerName: pattern }, { customerPhone: pattern }];
  }
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = query.from;
    if (query.to) {
      const end = new Date(query.to);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }
  return filter;
}

export async function listSales(query) {
  const filter = buildSaleFilter(query);
  const paging = pageParams(query);
  const [items, total] = await Promise.all([
    Sale.find(filter, { idempotencyKey: 0 })
      .sort({ createdAt: -1 })
      .skip(paging.skip)
      .limit(paging.limit)
      .populate({ path: "soldBy", select: "name userId" })
      .lean(),
    Sale.countDocuments(filter),
  ]);
  return pageResult(items.map(toId), total, paging);
}

export async function streamSalesCsv(query, res) {
  const cursor = Sale.find(buildSaleFilter(query), { idempotencyKey: 0 })
    .sort({ createdAt: -1 })
    .limit(50_000)
    .populate({ path: "soldBy", select: "name userId" })
    .lean()
    .cursor();

  res.write("\uFEFF");
  res.write(csvRow(["Invoice", "Date", "Customer", "Phone", "Products", "Subtotal", "GST", "Discount", "Grand Total", "Status", "Sold By"]));
  for await (const s of cursor) {
    const products = (s.lines || []).map((l) => `${l.name} x ${l.qty}`).join("; ");
    res.write(
      csvRow([
        s.invoiceNumber,
        s.createdAt,
        s.customerName,
        s.customerPhone,
        products,
        s.subtotal,
        s.taxTotal,
        s.discount,
        s.grandTotal,
        s.status,
        s.soldBy ? `${s.soldBy.name} (${s.soldBy.userId})` : "",
      ]),
    );
  }
  res.end();
}

export async function deleteSaleHistory(id, ctx) {
  const deleted = await Sale.findByIdAndDelete(id).lean();
  if (!deleted) throw ApiError.notFound("Invoice not found");
  await audit(ctx, "sale.history_delete", "Sale", id, { invoiceNumber: deleted.invoiceNumber });
  invalidateDashboard();
  return { deletedCount: 1, message: `Deleted ${deleted.invoiceNumber} from sales history.` };
}

export async function deleteSalesHistoryBulk(query, ctx) {
  const filter = query.all ? {} : buildSaleFilter(query);
  if (!query.all && Object.keys(filter).length === 0) {
    throw ApiError.badRequest("Apply at least one filter or choose Delete All.");
  }
  const result = await Sale.deleteMany(filter);
  await audit(ctx, "sale.history_bulk_delete", "Sale", null, { all: Boolean(query.all), deletedCount: result.deletedCount });
  invalidateDashboard();
  return { deletedCount: result.deletedCount, message: `Deleted ${result.deletedCount} sales record(s).` };
}

export async function getSale(id) {
  const doc = await Sale.findById(id, { idempotencyKey: 0 })
    .populate({ path: "soldBy", select: "name userId" })
    .populate({ path: "voidedBy", select: "name userId" })
    .lean();
  if (!doc) throw ApiError.notFound("Invoice not found");
  return toId(doc);
}
