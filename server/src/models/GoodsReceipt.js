import mongoose from "mongoose";

const receiptLineSchema = new mongoose.Schema(
  {
    itemType: { type: String, enum: ["Material", "Yantra"], required: true },
    itemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    barcode: { type: String, required: true },
    name: { type: String, required: true },
    unit: { type: String, required: true },
    qty: { type: Number, required: true, min: 0.0001 },
    costPrice: { type: Number, min: 0, default: 0 },
    batchNo: { type: String, trim: true, maxlength: 64, default: "" },
  },
  { _id: false },
);

const goodsReceiptSchema = new mongoose.Schema(
  {
    grnNumber: { type: String, required: true, unique: true },
    supplier: { type: String, trim: true, maxlength: 120, default: "" },
    invoiceNo: { type: String, trim: true, maxlength: 64, default: "" },
    notes: { type: String, trim: true, maxlength: 300, default: "" },
    lines: { type: [receiptLineSchema], validate: (v) => v.length > 0 },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    idempotencyKey: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

goodsReceiptSchema.index({ createdAt: -1 });

export const GoodsReceipt = mongoose.model("GoodsReceipt", goodsReceiptSchema);
