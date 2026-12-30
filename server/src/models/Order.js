import mongoose from "mongoose";
import { randomToken } from "../utils/tokens.js";

export const ORDER_STATUSES = ["Open", "In Production", "Completed", "Dispatched", "Cancelled"];
export const HISTORY_STATUSES = ["Dispatched", "Cancelled"];
export const ACTIVE_STATUSES = ["Open", "In Production"];

/** Allowed status transitions. Dispatched and Cancelled are final. */
export const ORDER_TRANSITIONS = {
  Open: ["In Production", "Completed", "Cancelled"],
  "In Production": ["Completed", "Cancelled"],
  Completed: ["Dispatched"],
  Dispatched: [],
  Cancelled: [],
};

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    barcode: { type: String, unique: true, sparse: true, trim: true },
    yantraId: { type: mongoose.Schema.Types.ObjectId, ref: "Yantra", required: true },
    quantity: { type: Number, required: true, min: 1, max: 1_000_000 },
    customer: { type: String, trim: true, maxlength: 120, default: "Walk-in customer" },
    status: { type: String, enum: ORDER_STATUSES, default: "Open" },
    splitFrom: { type: String, default: null },
    qrToken: { type: String, required: true, unique: true, select: false, default: () => randomToken() },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    materialsIssuedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    dispatchedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    // Cleared from the board by an admin. Kept so stock movements and customer orders stay traceable.
    historyClearedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ yantraId: 1, createdAt: -1 });

export const Order = mongoose.model("Order", orderSchema);
