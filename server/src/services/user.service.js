import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { User } from "../models/User.js";
import { Order } from "../models/Order.js";
import { StockMovement } from "../models/StockMovement.js";
import { GoodsReceipt } from "../models/GoodsReceipt.js";
import { Sale } from "../models/Sale.js";
import { AuditLog } from "../models/AuditLog.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { DEFAULT_PERMISSIONS, resolvePermissions } from "../config/permissions.js";
import { getEnv } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, pageParams, pageResult, sortSpec } from "../utils/pagination.js";
import { audit } from "./audit.service.js";
import { toId } from "./context.js";

const FIELDS = { name: 1, email: 1, userId: 1, role: 1, permissions: 1, isActive: 1, deletedAt: 1, lastLoginAt: 1, createdAt: 1, updatedAt: 1 };

function shapeUser(u) {
  const shaped = toId(u);
  shaped.permissions = resolvePermissions(shaped);
  return shaped;
}

export const hashPassword = (password) => bcrypt.hash(password, getEnv().BCRYPT_COST);

export async function listUsers(query) {
  const filter = { deletedAt: null };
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
  return pageResult(items.map(shapeUser), total, paging);
}

/** Minimal dealer directory for movement forms and filters. */
export async function listDealers() {
  const dealers = await User.find({ role: "dealer", isActive: true }, { name: 1, userId: 1 }).sort({ name: 1 }).limit(500).lean();
  return dealers.map(toId);
}

export async function createUser({ password, permissions, ...data }, ctx) {
  const resolvedPerms = permissions ?? DEFAULT_PERMISSIONS[data.role] ?? [];
  const user = await User.create({ ...data, permissions: resolvedPerms, passwordHash: await hashPassword(password) });
  await audit(ctx, "user.create", "User", user._id, { role: user.role, userId: user.userId });
  return shapeUser(await User.findById(user._id, FIELDS).lean());
}

async function revokeSessions(userId) {
  await Promise.all([
    User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }),
    RefreshToken.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
  ]);
}

export async function updateUser(id, data, ctx) {
  if (id === ctx.user.id && ((data.role && data.role !== "admin") || data.isActive === false)) {
    throw ApiError.badRequest("You cannot remove your own admin access");
  }
  const existing = await User.findById(id, { role: 1, permissions: 1, userId: 1 }).lean();
  if (!existing) throw ApiError.notFound("User not found");

  const update = { ...data };
  if (data.role && !data.permissions) {
    update.permissions = DEFAULT_PERMISSIONS[data.role] ?? [];
  }
  if ((data.role || existing.role) === "admin" && update.permissions) {
    update.permissions = DEFAULT_PERMISSIONS.admin;
  }

  const user = await User.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true, projection: FIELDS }).lean();
  if (!user) throw ApiError.notFound("User not found");
  if (data.role || data.isActive === false || data.permissions) await revokeSessions(id);
  const actionName = data.permissions ? "user.permissions_update" : "user.update";
  await audit(ctx, actionName, "User", id, {
    targetUserId: existing.userId,
    fields: Object.keys(update),
    ...(data.permissions ? { permissions: update.permissions } : {}),
  });
  return shapeUser(user);
}

export async function deleteUser(id, ctx) {
  if (id === ctx.user.id) {
    throw ApiError.badRequest("You cannot delete your own account");
  }
  const target = await User.findById(id, { role: 1, userId: 1, isActive: 1 }).lean();
  if (!target) throw ApiError.notFound("User not found");

  if (target.role === "admin" && target.isActive) {
    const otherAdmins = await User.countDocuments({ role: "admin", isActive: true, deletedAt: null, _id: { $ne: id } });
    if (otherAdmins === 0) {
      throw ApiError.badRequest("Cannot delete the last remaining active admin");
    }
  }

  await revokeSessions(id);

  const CustomerOrder = mongoose.models.CustomerOrder;
  const checks = [
    Order.exists({ createdBy: id }),
    StockMovement.exists({ performedBy: id }),
    GoodsReceipt.exists({ receivedBy: id }),
    Sale.exists({ soldBy: id }),
    AuditLog.exists({ actor: id }),
  ];
  if (CustomerOrder) checks.push(CustomerOrder.exists({ $or: [{ createdBy: id }, { "items.deliveries.deliveredBy": id }] }));
  const hasLinked = (await Promise.all(checks)).some(Boolean);

  if (hasLinked) {
    await User.updateOne({ _id: id }, { $set: { isActive: false, deletedAt: new Date() } });
    await audit(ctx, "user.deactivate", "User", id, { userId: target.userId, reason: "linked_records" });
    return { action: "deactivated", message: "User has linked records, so the account was deactivated and all sessions were revoked." };
  }

  await User.deleteOne({ _id: id });
  await audit(ctx, "user.delete", "User", id, { userId: target.userId });
  return { action: "deleted", message: "User deleted permanently." };
}

export async function resetPassword(id, password, ctx) {
  const user = await User.findByIdAndUpdate(id, { $set: { passwordHash: await hashPassword(password), failedLoginAttempts: 0, lockUntil: null } });
  if (!user) throw ApiError.notFound("User not found");
  await revokeSessions(id);
  await audit(ctx, "user.password_reset", "User", id);
}
