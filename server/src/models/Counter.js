import mongoose from "mongoose";

const counterSchema = new mongoose.Schema(
  { _id: { type: String, required: true }, seq: { type: Number, default: 0 } },
  { versionKey: false },
);

export const Counter = mongoose.model("Counter", counterSchema);

/** Atomically returns the next human-readable code, e.g. MAT-007. */
export async function nextCode(prefix, session) {
  const counter = await Counter.findOneAndUpdate(
    { _id: prefix },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session },
  ).lean();
  return `${prefix}-${String(counter.seq).padStart(3, "0")}`;
}
