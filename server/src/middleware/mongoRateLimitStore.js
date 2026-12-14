import { RateLimitHit } from "../models/RateLimitHit.js";

/**
 * express-rate-limit store backed by MongoDB, so limits survive restarts and
 * are shared between server instances. Documents expire through a TTL index.
 */
export class MongoRateLimitStore {
  constructor({ prefix }) {
    this.prefix = `${prefix}:`;
    this.localKeys = false;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  #id(key) {
    return `${this.prefix}${key}`;
  }

  async get(key) {
    const doc = await RateLimitHit.findById(this.#id(key)).lean();
    if (!doc || doc.resetAt <= new Date()) return undefined;
    return { totalHits: doc.hits, resetTime: doc.resetAt };
  }

  async increment(key) {
    const id = this.#id(key);
    const now = new Date();
    const resetAt = new Date(now.getTime() + this.windowMs);
    // Start a fresh window when the stored one has expired, otherwise increment.
    const doc = await RateLimitHit.findOneAndUpdate(
      { _id: id },
      [
        {
          $set: {
            hits: { $cond: [{ $gt: ["$resetAt", now] }, { $add: ["$hits", 1] }, 1] },
            resetAt: { $cond: [{ $gt: ["$resetAt", now] }, "$resetAt", resetAt] },
          },
        },
      ],
      { upsert: true, new: true, updatePipeline: true },
    ).lean();
    return { totalHits: doc.hits, resetTime: doc.resetAt };
  }

  async decrement(key) {
    await RateLimitHit.updateOne({ _id: this.#id(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key) {
    await RateLimitHit.deleteOne({ _id: this.#id(key) });
  }

  async resetAll() {
    await RateLimitHit.deleteMany({ _id: { $regex: `^${this.prefix}` } });
  }
}
