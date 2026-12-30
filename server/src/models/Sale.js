import mongoose from "mongoose";

const saleLineSchema = new mongoose.Schema(
  {
    itemType: { type: String, enum: ["Material", "Yantra"], required: true },
    itemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    barcode: { type: String, required: true },
    name: { type: String, required: true },
    unit: { type: String, required: true },
    qty: { type: Number, required: true, min: 0.0001 },
    returnedQty: { type: Number, min: 0, default: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    taxPercent: { type: Number, required: true, min: 0, max: 100 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineTax: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const saleSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    barcode: { type: String, required: true, unique: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
    customerName: { type: String, trim: true, maxlength: 120, default: "Walk-in Customer" },
    customerPhone: { type: String, trim: true, maxlength: 24, default: "" },
    lines: { type: [saleLineSchema], validate: (v) => v.length > 0 },
    subtotal: { type: Number, required: true, min: 0 },
    taxTotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, min: 0, default: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    returnedTotal: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: ["COMPLETED", "PARTIAL_RETURN", "VOIDED"], default: "COMPLETED" },
    soldBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    voidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    voidedAt: { type: Date, default: null },
    voidReason: { type: String, trim: true, maxlength: 300, default: "" },
    idempotencyKey: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

saleSchema.index({ createdAt: -1 });
saleSchema.index({ status: 1, createdAt: -1 });

export const Sale = mongoose.model("Sale", saleSchema);
