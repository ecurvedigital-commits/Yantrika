import fs from "node:fs";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setEnvForTests } from "../src/config/env.js";

let replSet;
let app;
let User;
let Material;
let Yantra;
let Order;
let StockMovement;
let GoodsReceipt;
let Sale;
let RateLimitHit;
let Customer;
let CustomerOrder;

function extractCookie(setCookies, name) {
  const line = (setCookies || []).find((c) => c.startsWith(`${name}=`));
  if (!line) return "";
  return line.split(";")[0].slice(name.length + 1);
}

async function loginAgent(identifier, password) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ identifier, password });
  const csrf = extractCookie(res.headers["set-cookie"], "yk_csrf");
  return { agent, res, csrf };
}

beforeAll(async () => {
  const winMongod = "C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe";
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(winMongod) ? winMongod : undefined);

  replSet = await MongoMemoryReplSet.create({
    replSet: { name: "rs0", count: 1, storageEngine: "wiredTiger" },
    ...(systemBinary ? { binary: { systemBinary } } : {}),
  });

  setEnvForTests({
    NODE_ENV: "test",
    MONGODB_URI: replSet.getUri("yantrika_test"),
    JWT_ACCESS_SECRET: "vitest_k8f9q2m4x7z1p5r8w3y6n0b4v9c2h5j8",
    COOKIE_SECURE: "false",
    CORS_ORIGINS: "http://localhost:5173",
    BCRYPT_COST: "4",
    RATE_LIMIT_LOGIN_MAX: "8",
    RATE_LIMIT_LOGIN_ACCOUNT_MAX: "5",
    LOGIN_MAX_ATTEMPTS: "5",
  });

  const { connectDatabase } = await import("../src/config/db.js");
  await connectDatabase();

  const models = await import("../src/models/index.js");
  ({ User, Material, Yantra, Order, StockMovement, GoodsReceipt, Sale, RateLimitHit } = models);

  ({ Customer } = await import("../src/models/Customer.js"));
  ({ CustomerOrder } = await import("../src/models/CustomerOrder.js"));

  const { createApp } = await import("../src/app.js");
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Material.deleteMany({}),
    Yantra.deleteMany({}),
    Order.deleteMany({}),
    GoodsReceipt.deleteMany({}),
    Sale.deleteMany({}),
    Customer.deleteMany({}),
    CustomerOrder.deleteMany({}),
    StockMovement.collection.deleteMany({}),
    RateLimitHit.deleteMany({}),
  ]);

  const hash = await bcrypt.hash("Pass@12345", 4);
  await User.insertMany([
    { name: "Admin User", email: "admin@yantrika.in", userId: "ADM001", passwordHash: hash, role: "admin" },
    { name: "Manager User", email: "mgr@yantrika.in", userId: "MGR001", passwordHash: hash, role: "manager" },
    { name: "Dealer User", email: "dlr@yantrika.in", userId: "DLR001", passwordHash: hash, role: "dealer" },
  ]);
});

describe("Auth, RBAC, and Rate Limiting", () => {
  it("logs in with httpOnly cookies, enforces CSRF on mutations, and rotates refresh tokens", async () => {
    const { agent, res, csrf } = await loginAgent("ADM001", "Pass@12345");
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("admin");
    expect(csrf).toBeTruthy();

    const cookies = res.headers["set-cookie"].join("; ");
    expect(cookies).toContain("yk_at=");
    expect(cookies).toContain("HttpOnly");
    expect(cookies).toContain("SameSite=Strict");

    // Missing CSRF header is rejected
    const noCsrf = await agent.post("/api/v1/materials").send({ name: "Copper", unit: "pcs", stock: 10 });
    expect(noCsrf.status).toBe(403);

    // Valid CSRF succeeds
    const created = await agent
      .post("/api/v1/materials")
      .set("X-CSRF-Token", csrf)
      .send({ name: "Copper", unit: "pcs", stock: 10 });
    expect(created.status).toBe(201);

    // Refresh rotates token
    const refreshed = await agent.post("/api/v1/auth/refresh");
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.user.userId).toBe("ADM001");
  });

  it("enforces RBAC: dealer cannot create materials or manage users", async () => {
    const { agent, csrf } = await loginAgent("DLR001", "Pass@12345");

    const createMat = await agent
      .post("/api/v1/materials")
      .set("X-CSRF-Token", csrf)
      .send({ name: "Brass", unit: "pcs" });
    expect(createMat.status).toBe(403);

    const listUsers = await agent.get("/api/v1/users");
    expect(listUsers.status).toBe(403);
  });

  it("locks account after 5 failed logins and rate limits excessive requests with 429", async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post("/api/v1/auth/login").send({ identifier: "MGR001", password: "WrongPassword" });
      expect(res.status).toBe(401);
    }

    // 6th attempt hits per-account rate limit (429) or lockout
    const sixth = await request(app).post("/api/v1/auth/login").send({ identifier: "MGR001", password: "Pass@12345" });
    expect([401, 429]).toContain(sixth.status);

    // Trigger IP rate limit explicitly with another identifier
    let hit429 = false;
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).post("/api/v1/auth/login").send({ identifier: `OTHER${i}`, password: "Wrong" });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});

describe("Stock Atomicity, Concurrency, Idempotency, and QR", () => {
  it("prevents negative stock under concurrent outbound scans and supports idempotency", async () => {
    const admin = await loginAgent("ADM001", "Pass@12345");
    const dealer = await loginAgent("DLR001", "Pass@12345");

    const matRes = await admin.agent
      .post("/api/v1/materials")
      .set("X-CSRF-Token", admin.csrf)
      .send({ name: "Silver Foil", unit: "sheets", stock: 10, minimumStock: 5 });
    expect(matRes.status).toBe(201);
    const materialId = matRes.body.material.id;

    // Fetch QR image and resolve token from DB
    const qrImg = await admin.agent.get(`/api/v1/qr/material/${materialId}/image?format=png`);
    expect(qrImg.status).toBe(200);
    expect(qrImg.headers["content-type"]).toContain("image/png");

    const matDoc = await Material.findById(materialId).select("+qrToken").lean();
    const resolved = await dealer.agent.get(`/api/v1/qr/${matDoc.qrToken}/resolve`);
    expect(resolved.status).toBe(200);
    expect(resolved.body.type).toBe("material");

    // Idempotency: sending same key twice only applies once
    const idem1 = await dealer.agent
      .post("/api/v1/movements")
      .set("X-CSRF-Token", dealer.csrf)
      .send({ materialId, type: "INBOUND", quantity: 5, idempotencyKey: "idem-test-001" });
    expect(idem1.status).toBe(201);
    expect(idem1.body.material.stock).toBe(15);

    const idem2 = await dealer.agent
      .post("/api/v1/movements")
      .set("X-CSRF-Token", dealer.csrf)
      .send({ materialId, type: "INBOUND", quantity: 5, idempotencyKey: "idem-test-001" });
    expect(idem2.status).toBe(200);
    expect(idem2.body.replayed).toBe(true);
    expect(idem2.body.material.stock).toBe(15);

    // Concurrency: 4 parallel outbounds of 5 units each when stock is 15 -> at most 3 succeed, stock >= 0
    const results = await Promise.all(
      [1, 2, 3, 4].map((idx) =>
        dealer.agent
          .post("/api/v1/movements")
          .set("X-CSRF-Token", dealer.csrf)
          .send({ materialId, type: "OUTBOUND", quantity: 5, idempotencyKey: `conc-${idx}-key` }),
      ),
    );
    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);
    expect(successes.length).toBe(3);
    expect(conflicts.length).toBe(1);

    const finalMat = await Material.findById(materialId).lean();
    expect(finalMat.stock).toBe(0);
  });

  it("blocks order completion on shortage and consumes BOM stock atomically when sufficient", async () => {
    const admin = await loginAgent("ADM001", "Pass@12345");

    const mat = await admin.agent
      .post("/api/v1/materials")
      .set("X-CSRF-Token", admin.csrf)
      .send({ name: "Copper Plate", unit: "pcs", stock: 10, minimumStock: 5 });
    const materialId = mat.body.material.id;

    const yantra = await admin.agent
      .post("/api/v1/yantras")
      .set("X-CSRF-Token", admin.csrf)
      .send({ name: "Sri Yantra", materials: [{ materialId, quantity: 2 }] });
    expect(yantra.status).toBe(201);

    const order = await admin.agent
      .post("/api/v1/orders")
      .set("X-CSRF-Token", admin.csrf)
      .send({ yantraId: yantra.body.yantra.id, quantity: 6, customer: "Temple" });
    expect(order.status).toBe(201);
    const orderId = order.body.order.id;

    // 6 * 2 = 12 required, only 10 in stock -> blocked
    const blocked = await admin.agent
      .post(`/api/v1/orders/${orderId}/status`)
      .set("X-CSRF-Token", admin.csrf)
      .send({ status: "Completed" });
    expect(blocked.status).toBe(409);

    // Inbound 4 -> stock becomes 14
    await admin.agent
      .post("/api/v1/movements")
      .set("X-CSRF-Token", admin.csrf)
      .send({ materialId, type: "INBOUND", quantity: 4, idempotencyKey: "restock-for-order" });

    const completed = await admin.agent
      .post(`/api/v1/orders/${orderId}/status`)
      .set("X-CSRF-Token", admin.csrf)
      .send({ status: "Completed" });
    expect(completed.status).toBe(200);
    expect(completed.body.order.status).toBe("Completed");

    const afterMat = await Material.findById(materialId).lean();
    expect(afterMat.stock).toBe(2);
  });
});

describe("Image Upload Validation & GridFS", () => {
  it("rejects non-images/SVG and converts valid PNG to WebP in GridFS", async () => {
    const admin = await loginAgent("ADM001", "Pass@12345");
    const mat = await admin.agent
      .post("/api/v1/materials")
      .set("X-CSRF-Token", admin.csrf)
      .send({ name: "Teak Base", unit: "pcs", stock: 5 });
    const materialId = mat.body.material.id;

    // Fake PNG (text bytes) rejected by magic-byte check
    const fakeRes = await admin.agent
      .post(`/api/v1/materials/${materialId}/image`)
      .set("X-CSRF-Token", admin.csrf)
      .attach("image", Buffer.from("<svg><script>alert(1)</script></svg>"), {
        filename: "evil.png",
        contentType: "image/png",
      });
    expect(fakeRes.status).toBe(415);

    // Valid PNG -> re-encoded to WebP and served
    const pngBuffer = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 99, g: 102, b: 241 } },
    })
      .png()
      .toBuffer();

    const okRes = await admin.agent
      .post(`/api/v1/materials/${materialId}/image`)
      .set("X-CSRF-Token", admin.csrf)
      .attach("image", pngBuffer, { filename: "sample.png", contentType: "image/png" });
    expect(okRes.status).toBe(200);
    expect(okRes.body.image).toBeTruthy();

    const imgGet = await admin.agent.get(`/api/images/${okRes.body.image}`);
    expect(imgGet.status).toBe(200);
    expect(imgGet.headers["content-type"]).toBe("image/webp");
  });
});

describe("Barcode System, Goods Receipt, POS Sale & Rollback", () => {
  it("validates EAN-13 checksums, enforces barcode uniqueness, and renders barcode SVG", async () => {
    const admin = await loginAgent("ADM001", "Pass@12345");
    const mat = await admin.agent
      .post("/api/v1/materials")
      .set("X-CSRF-Token", admin.csrf)
      .send({ name: "Brass Plate", unit: "pcs", sellingPrice: 100, stock: 0 });
    expect(mat.status).toBe(201);
    const matId = mat.body.material.id;

    // Invalid EAN-13 check digit is rejected
    const badEan = await admin.agent
      .post("/api/v1/barcode/assign")
      .set("X-CSRF-Token", admin.csrf)
      .send({ itemType: "Material", itemId: matId, barcode: "2000000000010" });
    expect(badEan.status).toBe(400);

    // Valid EAN-13 (2000000000015) succeeds
    const goodEan = await admin.agent
      .post("/api/v1/barcode/assign")
      .set("X-CSRF-Token", admin.csrf)
      .send({ itemType: "Material", itemId: matId, barcode: "2000000000015" });
    expect(goodEan.status).toBe(200);
    expect(goodEan.body.item.barcode).toBe("2000000000015");

    // Duplicate barcode on another material is rejected
    const dup = await admin.agent
      .post("/api/v1/materials")
      .set("X-CSRF-Token", admin.csrf)
      .send({ name: "Other", unit: "pcs", barcode: "2000000000015" });
    expect(dup.status).toBe(409);

    // Barcode lookup & SVG render
    const lookup = await admin.agent.get("/api/v1/barcode/2000000000015");
    expect(lookup.status).toBe(200);
    expect(lookup.body.item.id).toBe(matId);

    const svgRes = await admin.agent.get(`/api/v1/barcode/image/material/${matId}?format=svg`);
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers["content-type"]).toContain("image/svg+xml");
  });

  it("posts GoodsReceipt, rejects selling raw materials, rolls back failed multi-line Sale, and voids Sale restoring stock", async () => {
    const admin = await loginAgent("ADM001", "Pass@12345");
    const m1 = (
      await admin.agent
        .post("/api/v1/materials")
        .set("X-CSRF-Token", admin.csrf)
        .send({ name: "Item A", unit: "pcs", costPrice: 50, stock: 0 })
    ).body.material;

    // Receive material via GRN
    const grn = await admin.agent
      .post("/api/v1/receipts")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        supplier: "Shree Metals",
        idempotencyKey: "grn-test-001",
        lines: [{ itemType: "Material", itemId: m1.id, qty: 10 }],
      });
    expect(grn.status).toBe(201);

    // Selling a raw Material in POS is blocked
    const matSale = await admin.agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        idempotencyKey: "sale-mat-blocked",
        lines: [{ itemType: "Material", itemId: m1.id, qty: 1 }],
      });
    expect(matSale.status).toBe(400);

    // Finished Yantra products for POS
    const y1 = (
      await admin.agent
        .post("/api/v1/yantras")
        .set("X-CSRF-Token", admin.csrf)
        .send({ name: "Yantra A", sellingPrice: 100, taxPercent: 18, stock: 10, materials: [{ materialId: m1.id, quantity: 1 }] })
    ).body.yantra;
    const y2 = (
      await admin.agent
        .post("/api/v1/yantras")
        .set("X-CSRF-Token", admin.csrf)
        .send({ name: "Yantra B", sellingPrice: 50, taxPercent: 18, stock: 2, materials: [{ materialId: m1.id, quantity: 1 }] })
    ).body.yantra;

    // Multi-line sale where line 2 is short (qty 5 > 2) must roll back line 1 too
    const failedSale = await admin.agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        idempotencyKey: "sale-rollback-001",
        lines: [
          { itemType: "Yantra", itemId: y1.id, qty: 3 },
          { itemType: "Yantra", itemId: y2.id, qty: 5 },
        ],
      });
    expect(failedSale.status).toBe(409);

    const y1AfterFail = await Yantra.findById(y1.id).lean();
    expect(y1AfterFail.stock).toBe(10);

    // Valid sale succeeds and voiding restores finished product stock
    const okSale = await admin.agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        idempotencyKey: "sale-ok-001",
        lines: [
          { itemType: "Yantra", itemId: y1.id, qty: 4 },
          { itemType: "Yantra", itemId: y2.id, qty: 1 },
        ],
      });
    expect(okSale.status).toBe(201);
    expect(okSale.body.sale.grandTotal).toBe(531);

    const voidRes = await admin.agent
      .post(`/api/v1/sales/${okSale.body.sale.id}/void`)
      .set("X-CSRF-Token", admin.csrf)
      .send({ reason: "Customer returned" });
    expect(voidRes.status).toBe(200);
    expect(voidRes.body.sale.status).toBe("VOIDED");

    const y1Restored = await Yantra.findById(y1.id).lean();
    expect(y1Restored.stock).toBe(10);
  });
});

describe("POS and production orders on customer accounts", () => {
  let admin;
  let product;
  let keySeq = 0;
  const post = (path, body) => admin.agent.post(`/api/v1${path}`).set("X-CSRF-Token", admin.csrf).send(body);
  const sell = (body, qty = 2, line = {}) =>
    post("/sales", { idempotencyKey: `cust-sale-${(keySeq += 1)}`, lines: [{ itemType: "Yantra", itemId: product.id, qty, ...line }], ...body });
  const detail = async (id) => (await admin.agent.get(`/api/v1/customers/${id}`)).body;
  const boardOrder = async (id) => (await admin.agent.get("/api/v1/orders")).body.items.find((o) => o.id === id);

  beforeEach(async () => {
    admin = await loginAgent("ADM001", "Pass@12345");
    const material = (await post("/materials", { name: "Sheet", unit: "pcs", stock: 1000 })).body.material;
    product = (
      await post("/yantras", { name: "Blocker", sellingPrice: 100, taxPercent: 18, stock: 50, materials: [{ materialId: material.id, quantity: 1 }] })
    ).body.yantra;
  });

  it("saves a walk-in as a customer and reuses the record for later bills", async () => {
    const first = await sell({ customerName: "Pramod Kumar", customerPhone: "+91 98378-27450", discount: 36 });
    expect(first.status).toBe(201);
    expect((await sell({ customerName: "Pramod", customerPhone: "9837827450" })).status).toBe(201);
    expect((await sell({ customerId: first.body.sale.customerId })).status).toBe(201);

    expect(await Customer.countDocuments()).toBe(1);
    const { customer, summary, orders } = await detail(first.body.sale.customerId);
    expect(customer.name).toBe("Pramod Kumar");
    expect(summary.totalOrders).toBe(3);
    expect(summary.pendingQty).toBe(0);
    const billed = orders.find((o) => o.invoiceNumber === first.body.sale.invoiceNumber);
    expect(billed.status).toBe("delivered");
    expect(billed.totalAmount).toBe(200);
    expect((await Yantra.findById(product.id).lean()).stock).toBe(44);
  });

  it("puts nameless bills on one shared walk-in record, even when billed at the same time", async () => {
    const results = await Promise.all([sell({}), sell({}), sell({})]);
    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(await Customer.countDocuments()).toBe(1);
    expect(await CustomerOrder.countDocuments()).toBe(3);
  });

  it("creates nothing when the sale fails or is replayed", async () => {
    expect((await sell({ customerName: "Nobody", customerPhone: "9000000001" }, 500)).status).toBe(409);
    expect(await Customer.countDocuments()).toBe(0);

    const body = { customerName: "Once", idempotencyKey: "cust-replay" };
    await sell(body);
    await sell(body);
    expect(await CustomerOrder.countDocuments()).toBe(1);
  });

  it("keeps the customer order in step with returns", async () => {
    const { sale } = (await sell({ customerName: "Om", customerPhone: "8278263738" }, 5)).body;
    const giveBack = (qty) => post(`/sales/${sale.id}/void`, { reason: "Return", items: [{ itemType: "Yantra", itemId: product.id, qty }] });

    expect((await giveBack(2)).status).toBe(200);
    let order = (await detail(sale.customerId)).orders[0];
    expect(order.items[0]).toMatchObject({ orderedQty: 3, deliveredQty: 3 });
    expect(order.totalAmount).toBe(354);

    expect((await giveBack(3)).status).toBe(200);
    order = (await detail(sale.customerId)).orders[0];
    expect(order.status).toBe("cancelled");
  });

  it("links production orders to the customer and fulfils them from POS without duplicates", async () => {
    const made = await post("/orders", { yantraId: product.id, quantity: 6, newCustomer: { name: "Manika", phone: "1234567890" } });
    expect(made.status).toBe(201);
    const { order } = made.body;
    const customerId = order.customerOrder.customer.id;
    expect((await detail(customerId)).summary.pendingQty).toBe(6);

    expect((await post(`/orders/${order.id}/status`, { status: "Completed" })).status).toBe(200);
    const billed = await sell({ customerId }, 6, { productionOrderId: order.id });
    expect(billed.status).toBe(201);

    let card = await boardOrder(order.id);
    expect(card.status).toBe("Dispatched");
    expect(card.customerOrder).toMatchObject({ status: "delivered", pendingQty: 0 });
    expect(await CustomerOrder.countDocuments()).toBe(1);
    expect((await sell({ customerId }, 6, { productionOrderId: order.id })).status).toBe(409);

    expect((await post(`/sales/${billed.body.sale.id}/void`, { reason: "Return" })).status).toBe(200);
    card = await boardOrder(order.id);
    expect(card.customerOrder).toMatchObject({ status: "pending", pendingQty: 6 });
  });

  it("shows a dispatched order as ready until the customer order is delivered", async () => {
    const customer = (await post("/customers", { name: "Sumit", phone: "9837302401" })).body.customer;
    const { order } = (await post("/orders", { yantraId: product.id, quantity: 4, customerId: customer.id })).body;
    await post(`/orders/${order.id}/status`, { status: "Completed" });
    await post(`/orders/${order.id}/status`, { status: "Dispatched" });
    expect((await boardOrder(order.id)).customerOrder).toMatchObject({ status: "pending", pendingQty: 4 });

    const co = (await detail(customer.id)).orders[0];
    expect((await post(`/customer-orders/${co.id}/deliver`, { idempotencyKey: `deliver-${co.id}`, deliveries: [{ itemId: co.items[0].id, qty: 4 }] })).status).toBe(200);
    expect((await boardOrder(order.id)).customerOrder).toMatchObject({ status: "delivered", pendingQty: 0 });
  });

  it("moves only the chosen quantity to the next production step", async () => {
    const { order } = (await post("/orders", { yantraId: product.id, quantity: 10, newCustomer: { name: "Om", phone: "8278263738" } })).body;
    const step = (id, status, quantity) => post(`/orders/${id}/status`, { status, quantity });
    expect((await step(order.id, "Completed", 11)).status).toBe(400);

    const batch = (await step(order.id, "Completed", 5)).body.order;
    expect(batch).toMatchObject({ orderNumber: `${order.orderNumber}-001`, quantity: 5, status: "Completed" });
    expect(await boardOrder(order.id)).toMatchObject({ quantity: 5, status: "Open" });
    expect((await Yantra.findById(product.id).lean()).stock).toBe(55);
    expect((await Material.findOne({ name: "Sheet" }).lean()).stock).toBe(995);

    expect((await step(batch.id, "Dispatched")).status).toBe(200);
    expect((await boardOrder(batch.id)).customerOrder.pendingQty).toBe(5);

    // Delivering the first five closes that batch while the rest is still open.
    const co = (await detail(order.customerOrder.customer.id)).orders[0];
    await post(`/customer-orders/${co.id}/deliver`, { idempotencyKey: `deliver-${co.id}`, deliveries: [{ itemId: co.items[0].id, qty: 5 }] });
    expect((await boardOrder(batch.id)).customerOrder.pendingQty).toBe(0);
    expect((await boardOrder(order.id)).customerOrder.pendingQty).toBe(5);

    // The rest still completes normally.
    expect((await step(order.id, "Completed")).status).toBe(200);
    expect((await Yantra.findById(product.id).lean()).stock).toBe(55);
  });

  it("keeps the customer order when only the remaining batch is cancelled", async () => {
    const { order } = (await post("/orders", { yantraId: product.id, quantity: 10, newCustomer: { name: "Om" } })).body;
    await post(`/orders/${order.id}/status`, { status: "Completed", quantity: 4 });
    await post(`/orders/${order.id}/status`, { status: "Cancelled" });
    expect((await CustomerOrder.findOne().lean()).status).toBe("pending");
  });

  it("splits a completed order when POS bills only part of it", async () => {
    const { order } = (await post("/orders", { yantraId: product.id, quantity: 10, newCustomer: { name: "Om" } })).body;
    await post(`/orders/${order.id}/status`, { status: "Completed" });
    expect((await sell({ customerId: order.customerOrder.customer.id }, 4, { productionOrderId: order.id })).status).toBe(201);
    expect(await boardOrder(order.id)).toMatchObject({ quantity: 6, status: "Completed" });
    expect((await CustomerOrder.findOne().lean()).items[0].deliveredQty).toBe(4);
  });

  it("offers delivery from stock and produces only the shortage", async () => {
    const customer = (await post("/customers", { name: "Manika" })).body.customer;
    const place = async (orderedQty) =>
      (await post("/customer-orders", { customer: customer.id, items: [{ itemType: "Yantra", itemId: product.id, orderedQty }] })).body.order;
    const listed = async (id) => (await admin.agent.get("/api/v1/customer-orders")).body.items.find((o) => o.id === id).items[0];

    const covered = await place(20);
    expect(await listed(covered.id)).toMatchObject({ availableQty: 20, shortageQty: 0, readyToDeliver: true });
    expect((await post(`/customer-orders/${covered.id}/produce`, {})).status).toBe(409);

    // Staff may still choose to produce for a covered order, up to what is pending.
    const pick = (order, qty) => post(`/customer-orders/${order.id}/produce`, { items: [{ itemId: order.items[0].id, qty }] });
    expect((await pick(covered, 21)).status).toBe(400);
    expect((await pick(covered, 8)).status).toBe(200);
    expect(await listed(covered.id)).toMatchObject({ availableQty: 20, inProductionQty: 8 });
    expect((await pick(covered, 13)).status).toBe(400);
    await Order.deleteMany({});

    await sell({ customerId: customer.id }, 0.5);
    await Yantra.updateOne({ _id: product.id }, { stock: 50 });
    const sources = async (source) => (await admin.agent.get(`/api/v1/customer-orders?source=${source}`)).body.items.map((o) => o.source);
    expect(await sources("pos")).toEqual(["pos"]);
    expect(await sources("orders")).toEqual(["manual"]);

    const big = await place(80);
    expect(await listed(big.id)).toMatchObject({ availableQty: 50, shortageQty: 30 });
    expect((await post(`/customer-orders/${big.id}/produce`, {})).status).toBe(200);
    expect((await Order.findOne().lean()).quantity).toBe(30);
    expect(await listed(big.id)).toMatchObject({ availableQty: 50, inProductionQty: 30, shortageQty: 0, readyToDeliver: true });
    expect((await post(`/customer-orders/${big.id}/produce`, {})).status).toBe(409);
  });

  it("lets only an admin clear finished orders, one by one or together", async () => {
    const make = async (status) => {
      const { order } = (await post("/orders", { yantraId: product.id, quantity: 1 })).body;
      for (const s of status === "Dispatched" ? ["Completed", "Dispatched"] : [status]) await post(`/orders/${order.id}/status`, { status: s });
      return order;
    };
    const open = (await post("/orders", { yantraId: product.id, quantity: 1 })).body.order;
    const first = await make("Dispatched");
    await make("Dispatched");
    await make("Cancelled");
    const clear = (who, path) => who.agent.delete(`/api/v1/orders/${path}`).set("X-CSRF-Token", who.csrf);
    const statuses = async () => (await admin.agent.get("/api/v1/orders")).body.items.map((o) => o.status).sort();

    const manager = await loginAgent("MGR001", "Pass@12345");
    expect((await clear(manager, `${first.id}/history`)).status).toBe(403);
    expect((await clear(manager, "history?status=Dispatched")).status).toBe(403);

    expect((await clear(admin, `${open.id}/history`)).status).toBe(409);
    expect((await clear(admin, "history")).status).toBe(400);
    expect((await clear(admin, `${first.id}/history`)).body.clearedCount).toBe(1);
    expect(await statuses()).toEqual(["Cancelled", "Dispatched", "Open"]);
    expect((await clear(admin, "history?status=Dispatched")).body.clearedCount).toBe(1);
    expect(await statuses()).toEqual(["Cancelled", "Open"]);
    expect(await Order.countDocuments()).toBe(4);
  });

  it("takes order rates only from the product price", async () => {
    const customer = (await post("/customers", { name: "Rate" })).body.customer;
    const line = { itemType: "Yantra", itemId: product.id, orderedQty: 10 };
    expect((await post("/customer-orders", { customer: customer.id, items: [{ ...line, rate: 1 }] })).status).toBe(400);
    const { order } = (await post("/customer-orders", { customer: customer.id, items: [line] })).body;
    expect(order.totalAmount).toBe(1000);

    const patch = (body) => admin.agent.patch(`/api/v1/customer-orders/${order.id}`).set("X-CSRF-Token", admin.csrf).send(body);
    const edit = { items: [{ _id: order.items[0].id, itemType: "Yantra", orderedQty: 10 }] };
    await Yantra.updateOne({ _id: product.id }, { sellingPrice: 150 });
    expect((await detail(customer.id)).orders[0].totalAmount).toBe(1000);
    expect((await patch(edit)).body.order.totalAmount).toBe(1500);

    // Once part of the line is delivered its rate no longer moves.
    const deliveries = [{ itemId: order.items[0].id, qty: 2 }];
    await post(`/customer-orders/${order.id}/deliver`, { idempotencyKey: `rate-${order.id}`, deliveries });
    await Yantra.updateOne({ _id: product.id }, { sellingPrice: 999 });
    expect((await patch(edit)).body.order.totalAmount).toBe(1500);
  });

  it("lets only admins and people an admin allows create production orders", async () => {
    const create = (who) => who.agent.post("/api/v1/orders").set("X-CSRF-Token", who.csrf).send({ yantraId: product.id, quantity: 1 });
    expect((await create(await loginAgent("MGR001", "Pass@12345"))).status).toBe(403);

    const manager = await User.findOne({ userId: "MGR001" }).lean();
    const grant = await admin.agent
      .patch(`/api/v1/users/${manager._id}`)
      .set("X-CSRF-Token", admin.csrf)
      .send({ permissions: ["orders", "orders_create"] });
    expect(grant.status).toBe(200);
    expect((await create(await loginAgent("MGR001", "Pass@12345"))).status).toBe(201);
    expect((await create(admin)).status).toBe(201);
  });

  it("ranks every customer when all rankings are requested", async () => {
    await post("/customers", { name: "No Orders" });
    await sell({ customerName: "One", customerPhone: "9000000001" });
    for (let i = 0; i < 2; i += 1) await sell({ customerName: "Two", customerPhone: "9000000002" });
    const ranking = async (limit) =>
      (await admin.agent.get(`/api/v1/analytics/customers?limit=${limit}`)).body.topCustomers.map((c) => [c.name, c.ordersCount]);
    expect(await ranking("all")).toEqual([["Two", 2], ["One", 1], ["No Orders", 0]]);
    expect(await ranking(1)).toEqual([["Two", 2]]);
  });
});
