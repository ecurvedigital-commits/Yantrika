import mongoose from "mongoose";
import { randomToken } from "../utils/tokens.js";

const componentSchema = new mongoose.Schema(
  {
    materialId: { type: mongoose.Schema.Types.ObjectId, ref: "Material", required: true },
    quantity: { type: Number, required: true, min: 0.0001 },
  },
  { _id: false },
);

const yantraSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    sku: { type: String, trim: true, maxlength: 64, default: "" },
    barcode: { type: String, required: true, unique: true, trim: true, maxlength: 64 },
    barcodeType: { type: String, enum: ["EAN13", "CODE128"], default: "CODE128" },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, trim: true, maxlength: 60, default: "Puja Yantra" },
    size: { type: String, trim: true, maxlength: 120, default: "" },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    sellingPrice: { type: Number, min: 0, default: 0 },
    costPrice: { type: Number, min: 0, default: 0 },
    taxPercent: { type: Number, min: 0, max: 100, default: 12 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    image: { type: mongoose.Schema.Types.ObjectId, default: null },
    materials: {
      type: [componentSchema],
      validate: {
        validator: (items) =>
          items.length > 0 && new Set(items.map((item) => String(item.materialId))).size === items.length,
        message: "A yantra needs at least one material and no duplicates",
      },
    },
    qrToken: { type: String, required: true, unique: true, select: false, default: () => randomToken() },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

yantraSchema.index({ archivedAt: 1, name: 1 });
yantraSchema.index({ "materials.materialId": 1 });

export const Yantra = mongoose.model("Yantra", yantraSchema);
