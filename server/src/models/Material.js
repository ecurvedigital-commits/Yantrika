import mongoose from "mongoose";
import { randomToken } from "../utils/tokens.js";

const materialSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    sku: { type: String, trim: true, maxlength: 64, default: "" },
    barcode: { type: String, required: true, unique: true, trim: true, maxlength: 64 },
    barcodeType: { type: String, enum: ["EAN13", "CODE128"], default: "CODE128" },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 60, default: "Other" },
    specification: { type: String, trim: true, maxlength: 160, default: "" },
    unit: { type: String, required: true, trim: true, maxlength: 20 },
    sellingPrice: { type: Number, min: 0, default: 0 },
    costPrice: { type: Number, min: 0, default: 0 },
    taxPercent: { type: Number, min: 0, max: 100, default: 18 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    openingStock: { type: Number, min: 0, default: 0 },
    minimumStock: { type: Number, required: true, min: 0, default: 0 },
    warehouse: { type: String, trim: true, maxlength: 80, default: "Main Godown A" },
    image: { type: mongoose.Schema.Types.ObjectId, default: null },
    qrToken: { type: String, required: true, unique: true, select: false, default: () => randomToken() },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

materialSchema.index({ archivedAt: 1, name: 1 });

export const Material = mongoose.model("Material", materialSchema);
