import mongoose from "mongoose";

export const CUSTOMER_ORDER_STATUSES = ["pending", "partial", "delivered", "cancelled"];

const deliveryEntrySchema = new mongoose.Schema(
  {
    qty: { type: Number, required: true, min: 0.0001 },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    date: { type: Date, default: Date.now },
    deliveredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    deliveredByName: { type: String, trim: true, maxlength: 80, default: "" },
    sale: { type: mongoose.Schema.Types.ObjectId, ref: "Sale", default: null },
  },
  { _id: true },
);

const customerOrderItemSchema = new mongoose.Schema(
  {
    itemType: { type: String, enum: ["Material", "Yantra"], default: "Material" },
    material: { type: mongoose.Schema.Types.ObjectId, ref: "Material", default: null },
    yantra: { type: mongoose.Schema.Types.ObjectId, ref: "Yantra", default: null },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    unit: { type: String, required: true, trim: true, maxlength: 20 },
    orderedQty: { type: Number, required: true, min: 0.0001 },
    deliveredQty: { type: Number, required: true, min: 0, default: 0 },
    rate: { type: Number, required: true, min: 0, default: 0 },
    deliveries: { type: [deliveryEntrySchema], default: [] },
  },
  { _id: true },
);

const customerOrderSchema = new mongoose.Schema(
  {
    orderNo: { type: String, required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true },
    items: { type: [customerOrderItemSchema], required: true, validate: [(v) => v.length > 0, "At least one item is required"] },
    status: { type: String, enum: CUSTOMER_ORDER_STATUSES, default: "pending" },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    deliveredAmount: { type: Number, required: true, min: 0, default: 0 },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    source: { type: String, enum: ["manual", "pos", "production"], default: "manual" },
    sale: { type: mongoose.Schema.Types.ObjectId, ref: "Sale", default: null },
    invoiceNumber: { type: String, trim: true, default: "" },
    productionSentAt: { type: Date, default: null },
    productionDispatchedAt: { type: Date, default: null },
    productionOrderNos: { type: [String], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, trim: true, maxlength: 80, default: "" },
  },
  { timestamps: true },
);

customerOrderSchema.index({ customer: 1 });
customerOrderSchema.index({ status: 1 });
customerOrderSchema.index({ productionOrderNos: 1 });
customerOrderSchema.index({ "items.deliveries.sale": 1 });
customerOrderSchema.index({ createdAt: -1 });
customerOrderSchema.index({ customer: 1, status: 1, createdAt: -1 });

export const CustomerOrder = mongoose.model("CustomerOrder", customerOrderSchema);
