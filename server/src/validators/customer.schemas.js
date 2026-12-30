import { z } from "zod";
import { CUSTOMER_ORDER_STATUSES } from "../models/CustomerOrder.js";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");
const trimmed = (min, max) => z.string().trim().min(min).max(max);
const optionalTrimmed = (max) => z.string().trim().max(max).optional().default("");
const positiveQty = z.coerce.number().finite().positive().max(1_000_000);

export const customerQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional().default(""),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    sort: z.string().trim().max(32).optional(),
    archived: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
  })
  .strict();

const addressEntrySchema = z
  .object({
    label: optionalTrimmed(40),
    line1: optionalTrimmed(200),
    city: optionalTrimmed(80),
    state: optionalTrimmed(80),
    pincode: optionalTrimmed(20),
    country: optionalTrimmed(80),
    address: optionalTrimmed(400),
  })
  .strict()
  .refine((a) => Boolean(a.address || a.line1 || a.city), {
    message: "Enter street/address or city",
  });

export const createCustomerSchema = z
  .object({
    name: trimmed(1, 120),
    phone: optionalTrimmed(24),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address")
      .optional()
      .default(""),
    address: optionalTrimmed(300),
    addresses: z.array(addressEntrySchema).max(20).optional().default([]),
    gstin: optionalTrimmed(20),
    notes: optionalTrimmed(500),
  })
  .strict();

export const updateCustomerSchema = z
  .object({
    name: trimmed(1, 120).optional(),
    phone: z.string().trim().max(24).optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address")
      .optional(),
    address: z.string().trim().max(300).optional(),
    addresses: z.array(addressEntrySchema).max(20).optional(),
    gstin: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: "Provide at least one field to update" });

const customerOrderItemInputSchema = z
  .object({
    itemId: objectId.optional(),
    itemType: z.enum(["Material", "Yantra"]).optional().default("Material"),
    material: objectId.optional(),
    yantra: objectId.optional(),
    orderedQty: positiveQty,
  })
  .strict()
  .refine((item) => Boolean(item.material || item.yantra || item.itemId), {
    message: "Select a material or product for each order line",
  });

export const customerOrderQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional().default(""),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    sort: z.string().trim().max(32).optional(),
    status: z.enum(CUSTOMER_ORDER_STATUSES).optional(),
    customer: objectId.optional(),
    source: z.enum(["pos", "orders"]).optional(),
    from: z.string().trim().max(32).optional(),
    to: z.string().trim().max(32).optional(),
  })
  .strict();

export const createCustomerOrderSchema = z
  .object({
    customer: objectId,
    items: z.array(customerOrderItemInputSchema).min(1, "Add at least one item").max(100),
    notes: optionalTrimmed(500),
  })
  .strict();

export const updateCustomerOrderSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            _id: objectId.optional(),
            itemType: z.enum(["Material", "Yantra"]).optional().default("Material"),
            material: objectId.optional(),
            yantra: objectId.optional(),
            itemId: objectId.optional(),
            orderedQty: positiveQty,
          })
          .strict(),
      )
      .min(1)
      .max(100)
      .optional(),
    notes: z.string().trim().max(500).optional(),
    status: z.enum(["cancelled"]).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: "Provide at least one field to update" });

export const deliverCustomerOrderSchema = z
  .object({
    deliveries: z
      .array(
        z
          .object({
            itemId: objectId,
            qty: positiveQty,
            note: optionalTrimmed(300),
          })
          .strict(),
      )
      .min(1, "Enter at least one delivery quantity")
      .max(100),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
  })
  .strict();

/** Without items, everything stock and running production cannot cover is produced. */
export const produceCustomerOrderSchema = z
  .object({
    items: z
      .array(z.object({ itemId: objectId, qty: z.coerce.number().int().min(1).max(1_000_000) }).strict())
      .min(1, "Enter a quantity for at least one item")
      .max(100)
      .refine((items) => new Set(items.map((i) => i.itemId)).size === items.length, { message: "Each item can be listed only once" })
      .optional(),
  })
  .strict();

export const receiptQuerySchema = z
  .object({
    from: z.string().trim().max(32).optional(),
    to: z.string().trim().max(32).optional(),
    orderId: objectId.optional(),
  })
  .strict();

export const customerAnalyticsQuerySchema = z
  .object({
    range: z.enum(["this_month", "last_30_days", "this_year", "custom", "all"]).optional().default("all"),
    from: z.string().trim().max(32).optional(),
    to: z.string().trim().max(32).optional(),
    limit: z.union([z.literal("all"), z.coerce.number().int().min(1).max(50)]).optional().default(10),
  })
  .strict();
