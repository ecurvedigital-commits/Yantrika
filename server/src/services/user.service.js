import bcrypt from "bcrypt";
import { User } from "../models/User.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { getEnv } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult, sortSpec } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { toId } from "./context.js";

const FIELDS = { name: 1, email: 1, userId: 1, role: 1, isActive: 1, lastLoginAt: 1, createdAt: 1, updatedAt: 1 };

export const hashPassword = (password) => bcrypt.hash(password, getEnv().BCRYPT_COST);

export async function listUsers(query) {
  const filter = {};
  if (query.role) filter.role = query.role;
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ name: pattern }, { email: pattern }, { userId: pattern }];
  }
  const paging = pageParams(query);
  const [items, total] = await Promise.all([
    User.find(filter, FIELDS).sort(sortSpec(query.sort, ["name", "userId", "role", "createdAt"], "name")).skip(paging.skip).limit(paging.limit).lean(),
    User.countDocuments(filter),
  ]);
  return pageResult(items.map(toId), total, paging);
}

/** Minimal dealer directory for movement forms and filters. */
export async function listDealers() {
  const dealers = await User.find({ role: "dealer", isActive: true }, { name: 1, userId: 1 }).sort({ name: 1 }).limit(500).lean();
  return dealers.map(toId);
}

export async function createUser({ password, ...data }, ctx) {
  const user = await User.create({ ...data, passwordHash: await hashPassword(password) });
  await audit(ctx, "user.create", "User", user._id, { role: user.role, userId: user.userId });
  return toId(await User.findById(user._id, FIELDS).lean());
}

async function revokeSessions(userId) {
  await Promise.all([
    User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }),
    RefreshToken.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
  ]);
}

export async function updateUser(id, data, ctx) {
  if (id === ctx.user.id && (data.role && data.role !== "admin" || data.isActive === false)) {
    throw ApiError.badRequest("You cannot remove your own admin access");
  }
  const user = await User.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true, projection: FIELDS }).lean();
  if (!user) throw ApiError.notFound("User not found");
  if (data.role || data.isActive === false) await revokeSessions(id);
  await audit(ctx, "user.update", "User", id, { fields: Object.keys(data) });
  return toId(user);
}

export async function resetPassword(id, password, ctx) {
  const user = await User.findByIdAndUpdate(id, { $set: { passwordHash: await hashPassword(password), failedLoginAttempts: 0, lockUntil: null } });
  if (!user) throw ApiError.notFound("User not found");
  await revokeSessions(id);
  await audit(ctx, "user.password_reset", "User", id);
}
