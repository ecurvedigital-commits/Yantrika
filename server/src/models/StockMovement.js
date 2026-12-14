import mongoose from "mongoose";

export const MOVEMENT_TYPES = [
  "INBOUND",
  "OUTBOUND",
  "RETURN",
  "ADJUSTMENT",
  "PRODUCTION_USE",
  "PRODUCTION_IN",
];

const stockMovementSchema = new mongoose.Schema(
  {
    itemType: { type: String, enum: ["Material", "Yantra"], default: "Material" },
    materialId: { type: mongoose.Schema.Types.ObjectId, ref: "Material", default: null },
    yantraId: { type: mongoose.Schema.Types.ObjectId, ref: "Yantra", default: null },
    type: { type: String, enum: MOVEMENT_TYPES, required: true },
    /** Signed change applied to stock (negative for outbound / production use). */
    quantity: { type: Number, required: true },
    balanceAfter: { type: Number, required: true, min: 0 },
    refType: {
      type: String,
      enum: ["GoodsReceipt", "Sale", "Order", "Stocktake", "Manual"],
      default: "Manual",
    },
    refId: { type: mongoose.Schema.Types.ObjectId, default: null },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
    dealerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    idempotencyKey: { type: String, required: true, unique: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

stockMovementSchema.index({ materialId: 1, createdAt: -1 });
stockMovementSchema.index({ yantraId: 1, createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });
stockMovementSchema.index({ dealerId: 1, createdAt: -1 });
stockMovementSchema.index({ orderId: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });

// Append-only ledger: block every update and delete path.
const blocked = function blockMutation() {
  throw new Error("Stock movements are append-only and cannot be changed or deleted");
};
for (const hook of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
]) {
  stockMovementSchema.pre(hook, blocked);
}
stockMovementSchema.pre("save", function preventResave() {
  if (!this.isNew) throw new Error("Stock movements are append-only");
});

export const StockMovement = mongoose.model("StockMovement", stockMovementSchema);
