import { AuditLog } from "../models/AuditLog.js";
import { logger } from "../config/logger.js";

/**
 * Writes an audit entry. Pass a session to make it part of a transaction;
 * without one, failures are logged but never break the request.
 */
export async function audit(ctx, action, entity, entityId, meta, session) {
  const doc = {
    actor: ctx?.user?.id ?? null,
    actorLabel: ctx?.user?.userId ?? meta?.identifier ?? "",
    action,
    entity,
    entityId: entityId ? String(entityId) : null,
    ip: ctx?.ip,
    userAgent: ctx?.userAgent,
    requestId: ctx?.requestId,
    meta,
  };
  if (session) {
    await AuditLog.create([doc], { session });
    return;
  }
  try {
    await AuditLog.create(doc);
  } catch (error) {
    logger.error({ err: error, action }, "Audit log write failed");
  }
}
