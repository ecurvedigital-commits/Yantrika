import { z } from "zod";
import { ROLES } from "../models/User.js";
import { HISTORY_STATUSES, ORDER_STATUSES } from "../models/Order.js";
import { MOVEMENT_TYPES } from "../models/StockMovement.js";
import { ALL_TAB_KEYS } from "../config/permissions.js";
import { QR_TOKEN_PATTERN } from "../utils/tokens.js";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID");
const trimmed = (min, max) => z.string().trim().min(min).max(max);
const optionalTrimmed = (max) => z.string().trim().max(max).optional().default("");
const positiveQty = z.coerce.number().finite().positive().max(1_000_000);
const nonNegative = z.coerce.number().finite().min(0).max(1_000_000_000);
const idempotencyKey = z
  .string()
  .trim()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9:_-]+$/, "Invalid idempotency key");

const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128)
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v), {
    message: "Password must include uppercase, lowercase, and a number",
  });

export const idParamSchema = z.object({ id: objectId }).strict();

export const qrTokenParamSchema = z
  .object({
    token: z.string().regex(QR_TOKEN_PATTERN, "Invalid QR token"),
  })
  .strict();

export const qrImageParamSchema = z
  .object({
    entityType: z.enum(["material", "yantra", "order"]),
    id: objectId,
  })
  .strict();

export const qrImageQuerySchema = z
  .object({
    format: z.enum(["png", "svg"]).optional().default("png"),
  })
  .strict();

export const paginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
    q: z.string().trim().max(100).optional(),
    sort: z.string().trim().max(32).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    identifier: trimmed(2, 254),
    password: z.string().min(1).max(128),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict();

export const materialQuerySchema = paginationQuerySchema
  .extend({
    category: z.string().trim().max(60).optional(),
    warehouse: z.string().trim().max(80).optional(),
    lowStock: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
    archived: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
  })
  .strict();

const unitSchema = trimmed(1, 20).refine((v) => !/^\d/.test(v), {
  message: "Unit must be a measurement unit (e.g. pcs, kg, ml), not a number",
});

export const createMaterialSchema = z
  .object({
    name: trimmed(1, 120),
    sku: optionalTrimmed(64),
    barcode: z.string().trim().min(4).max(64).optional(),
    category: trimmed(1, 60).optional().default("Other"),
    specification: optionalTrimmed(160),
    unit: unitSchema,
    sellingPrice: nonNegative.optional().default(0),
    costPrice: nonNegative.optional().default(0),
    taxPercent: z.coerce.number().finite().min(0).max(100).optional().default(18),
    stock: nonNegative.optional().default(0),
    minimumStock: nonNegative.optional().default(0),
    warehouse: trimmed(1, 80).optional().default("Main Godown A"),
    note: optionalTrimmed(300),
  })
  .strict();

export const updateMaterialSchema = z
  .object({
    name: trimmed(1, 120).optional(),
    sku: z.string().trim().max(64).optional(),
    category: trimmed(1, 60).optional(),
    specification: z.string().trim().max(160).optional(),
    unit: unitSchema.optional(),
    sellingPrice: nonNegative.optional(),
    costPrice: nonNegative.optional(),
    taxPercent: z.coerce.number().finite().min(0).max(100).optional(),
    minimumStock: nonNegative.optional(),
    warehouse: trimmed(1, 80).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "Provide at least one field to update" });

const bomItemSchema = z
  .object({
    materialId: objectId,
    quantity: positiveQty,
  })
  .strict();

export const yantraQuerySchema = paginationQuerySchema
  .extend({
    category: z.string().trim().max(60).optional(),
    archived: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
  })
  .strict();

export const createYantraSchema = z
  .object({
    name: trimmed(1, 120),
    sku: optionalTrimmed(64),
    barcode: z.string().trim().min(4).max(64).optional(),
    category: trimmed(1, 60).optional().default("Puja Yantra"),
    size: optionalTrimmed(120),
    description: optionalTrimmed(1000),
    sellingPrice: nonNegative.optional().default(0),
    costPrice: nonNegative.optional().default(0),
    taxPercent: z.coerce.number().finite().min(0).max(100).optional().default(12),
    stock: nonNegative.optional().default(0),
    materials: z
      .array(bomItemSchema)
      .max(100)
      .optional()
      .default([])
      .refine((items) => new Set(items.map((i) => i.materialId)).size === items.length, {
        message: "Duplicate materials are not allowed in the BOM",
      }),
  })
  .strict();

export const updateYantraSchema = z
  .object({
    name: trimmed(1, 120).optional(),
    sku: z.string().trim().max(64).optional(),
    category: trimmed(1, 60).optional(),
    size: z.string().trim().max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    sellingPrice: nonNegative.optional(),
    costPrice: nonNegative.optional(),
    taxPercent: z.coerce.number().finite().min(0).max(100).optional(),
    materials: z
      .array(bomItemSchema)
      .max(100)
      .refine((items) => new Set(items.map((i) => i.materialId)).size === items.length, {
        message: "Duplicate materials are not allowed in the BOM",
      })
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "Provide at least one field to update" });

export const orderQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(ORDER_STATUSES).optional(),
    yantraId: objectId.optional(),
  })
  .strict();

export const clearOrderHistorySchema = z.object({ status: z.enum(HISTORY_STATUSES) }).strict();

export const createOrderSchema = z
  .object({
    yantraId: objectId,
    quantity: z.coerce.number().int().min(1).max(1_000_000),
    customer: trimmed(1, 120).optional().default("Walk-in customer"),
    customerId: objectId.optional(),
    newCustomer: z.object({ name: trimmed(1, 120), phone: optionalTrimmed(24) }).strict().optional(),
  })
  .strict()
  .refine((data) => !(data.customerId && data.newCustomer), { message: "Choose an existing customer or add a new one, not both" });

export const updateOrderSchema = z
  .object({
    quantity: z.coerce.number().int().min(1).max(1_000_000).optional(),
    customer: trimmed(1, 120).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "Provide at least one field to update" });

export const orderStatusSchema = z
  .object({
    status: z.enum(ORDER_STATUSES),
    quantity: z.coerce.number().int().min(1).max(1_000_000).optional(),
  })
  .strict()
  .refine((d) => d.quantity === undefined || d.status !== "Cancelled", { message: "An order is cancelled as a whole" });

export const issueOrderMaterialsSchema = z
  .object({
    idempotencyKey,
    note: optionalTrimmed(300),
    dealerId: objectId.optional(),
  })
  .strict();

export const movementQuerySchema = paginationQuerySchema
  .extend({
    materialId: objectId.optional(),
    yantraId: objectId.optional(),
    type: z.enum(MOVEMENT_TYPES).optional(),
    dealerId: objectId.optional(),
    orderId: objectId.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .strict();

export const createMovementSchema = z
  .object({
    itemType: z.enum(["Material", "Yantra"]).optional().default("Material"),
    materialId: objectId.optional(),
    yantraId: objectId.optional(),
    type: z.enum(["INBOUND", "OUTBOUND"]),
    quantity: positiveQty,
    orderId: objectId.nullable().optional(),
    dealerId: objectId.nullable().optional(),
    note: optionalTrimmed(300),
    idempotencyKey,
  })
  .strict()
  .refine((d) => (d.itemType === "Yantra" ? Boolean(d.yantraId) : Boolean(d.materialId)), {
    message: "Provide materialId or yantraId matching itemType",
  });

export const adjustStockSchema = z
  .object({
    itemType: z.enum(["Material", "Yantra"]).optional().default("Material"),
    materialId: objectId.optional(),
    yantraId: objectId.optional(),
    newStock: nonNegative,
    note: trimmed(1, 300),
    idempotencyKey,
  })
  .strict()
  .refine((d) => (d.itemType === "Yantra" ? Boolean(d.yantraId) : Boolean(d.materialId)), {
    message: "Provide materialId or yantraId matching itemType",
  });

export const barcodeCodeParamSchema = z
  .object({
    code: z.string().trim().min(3).max(64),
  })
  .strict();

export const barcodeImageParamSchema = z
  .object({
    itemType: z.enum(["material", "yantra", "order", "sale"]),
    id: objectId,
  })
  .strict();

export const barcodeImageQuerySchema = z
  .object({
    format: z.enum(["svg", "png"]).optional().default("svg"),
    v: z.string().max(16).optional(),
  })
  .strict();

export const assignBarcodeSchema = z
  .object({
    itemType: z.enum(["Material", "Yantra"]),
    itemId: objectId,
    barcode: z.string().trim().min(4).max(64),
  })
  .strict();

export const generateBarcodeSchema = z
  .object({
    itemType: z.enum(["Material", "Yantra"]),
    itemId: objectId,
    format: z.enum(["CODE128", "EAN13"]).optional().default("CODE128"),
  })
  .strict();

export const createReceiptSchema = z
  .object({
    supplier: optionalTrimmed(120),
    invoiceNo: optionalTrimmed(64),
    notes: optionalTrimmed(300),
    idempotencyKey,
    lines: z
      .array(
        z
          .object({
            itemType: z.enum(["Material", "Yantra"]).default("Material"),
            itemId: objectId,
            qty: positiveQty,
            costPrice: nonNegative.optional(),
            batchNo: optionalTrimmed(64),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();

export const createSaleSchema = z
  .object({
    customerId: objectId.optional(),
    customerName: trimmed(1, 120).optional().default("Walk-in Customer"),
    customerPhone: optionalTrimmed(24),
    discount: nonNegative.optional().default(0),
    idempotencyKey,
    lines: z
      .array(
        z
          .object({
            itemType: z.enum(["Material", "Yantra"]),
            itemId: objectId,
            qty: positiveQty,
            productionOrderId: objectId.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200)
      .refine((lines) => new Set(lines.map((l) => l.itemId)).size === lines.length, {
        message: "Each product can appear only once on a bill. Increase its quantity instead.",
      }),
  })
  .strict();

export const saleQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(["COMPLETED", "PARTIAL_RETURN", "VOIDED"]).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .strict();

export const deleteSalesHistorySchema = z
  .object({
    status: z.enum(["COMPLETED", "PARTIAL_RETURN", "VOIDED"]).optional(),
    q: z.string().trim().max(100).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    all: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
  })
  .strict();

export const deleteMovementsHistorySchema = z
  .object({
    materialId: objectId.optional(),
    yantraId: objectId.optional(),
    type: z.enum(MOVEMENT_TYPES).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    all: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
  })
  .strict();

export const voidSaleSchema = z
  .object({
    reason: trimmed(1, 300).optional().default("Customer return"),
    items: z
      .array(
        z
          .object({
            itemType: z.enum(["Material", "Yantra"]),
            itemId: objectId,
            qty: positiveQty,
          })
          .strict(),
      )
      .min(1)
      .max(100)
      .optional(),
  })
  .strict();

export const userQuerySchema = paginationQuerySchema
  .extend({
    role: z.enum(ROLES).optional(),
  })
  .strict();

export const createUserSchema = z
  .object({
    name: trimmed(1, 80),
    email: z.string().trim().toLowerCase().email().max(254),
    userId: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,32}$/, "User ID must be 3-32 letters, numbers, _ or -"),
    password: passwordSchema,
    role: z.enum(ROLES),
    permissions: z.array(z.enum(ALL_TAB_KEYS)).optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: trimmed(1, 80).optional(),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    role: z.enum(ROLES).optional(),
    permissions: z.array(z.enum(ALL_TAB_KEYS)).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "Provide at least one field to update" });

export const resetUserPasswordSchema = z
  .object({
    password: passwordSchema,
  })
  .strict();
