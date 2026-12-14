import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorLabel: { type: String, default: "" },
    action: { type: String, required: true },
    entity: { type: String, required: true },
    entityId: { type: String, default: null },
    ip: String,
    userAgent: String,
    requestId: String,
    meta: { type: mongoose.Schema.Types.Mixed, default: undefined },
    timestamp: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ entity: 1, entityId: 1, timestamp: -1 });
auditLogSchema.index({ actor: 1, timestamp: -1 });

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
