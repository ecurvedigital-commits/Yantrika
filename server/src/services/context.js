import mongoose from "mongoose";

/** Request metadata passed to services (audit, ownership). */
export function contextFrom(req) {
  return {
    user: req.user ?? null,
    ip: req.ip,
    userAgent: req.get("user-agent")?.slice(0, 300) ?? "",
    requestId: req.id,
  };
}

/** Runs fn inside a MongoDB transaction with automatic retry on transient errors. */
export async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(
      async () => {
        result = await fn(session);
      },
      { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } },
    );
    return result;
  } finally {
    await session.endSession();
  }
}

export function toId(doc) {
  if (!doc) return doc;
  const { _id, __v, ...rest } = doc;
  return { id: String(_id), ...rest };
}

export const roundQty = (value) => Math.round(value * 10_000) / 10_000;
