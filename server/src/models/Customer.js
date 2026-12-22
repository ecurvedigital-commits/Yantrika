import mongoose from "mongoose";

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 24, default: "" },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    address: { type: String, trim: true, maxlength: 300, default: "" },
    addresses: {
      type: [
        {
          label: { type: String, trim: true, maxlength: 40, default: "Primary" },
          line1: { type: String, trim: true, maxlength: 200, default: "" },
          city: { type: String, trim: true, maxlength: 80, default: "" },
          state: { type: String, trim: true, maxlength: 80, default: "" },
          pincode: { type: String, trim: true, maxlength: 20, default: "" },
          country: { type: String, trim: true, maxlength: 80, default: "India" },
          address: { type: String, required: true, trim: true, maxlength: 400 },
        },
      ],
      default: [],
    },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 20, default: "" },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    isActive: { type: Boolean, default: true },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

customerSchema.index({ name: 1 });
customerSchema.index({ phone: 1 });
customerSchema.index({ archivedAt: 1, name: 1 });

export const Customer = mongoose.model("Customer", customerSchema);
