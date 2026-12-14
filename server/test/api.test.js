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

  it("posts GoodsReceipt, rolls back failed multi-line Sale, and voids Sale restoring stock", async () => {
    const admin = await loginAgent("ADM001", "Pass@12345");
    const m1 = (
      await admin.agent
        .post("/api/v1/materials")
        .set("X-CSRF-Token", admin.csrf)
        .send({ name: "Item A", unit: "pcs", sellingPrice: 100, taxPercent: 18, stock: 0 })
    ).body.material;
    const m2 = (
      await admin.agent
        .post("/api/v1/materials")
        .set("X-CSRF-Token", admin.csrf)
        .send({ name: "Item B", unit: "pcs", sellingPrice: 50, taxPercent: 18, stock: 0 })
    ).body.material;

    // Receive via GRN
    const grn = await admin.agent
      .post("/api/v1/receipts")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        supplier: "Shree Metals",
        idempotencyKey: "grn-test-001",
        lines: [
          { itemType: "Material", itemId: m1.id, qty: 10 },
          { itemType: "Material", itemId: m2.id, qty: 2 },
        ],
      });
    expect(grn.status).toBe(201);

    // Multi-line sale where line 2 is short (qty 5 > 2) must roll back line 1 too
    const failedSale = await admin.agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        idempotencyKey: "sale-rollback-001",
        lines: [
          { itemType: "Material", itemId: m1.id, qty: 3 },
          { itemType: "Material", itemId: m2.id, qty: 5 },
        ],
      });
    expect(failedSale.status).toBe(409);

    const m1AfterFail = await Material.findById(m1.id).lean();
    expect(m1AfterFail.stock).toBe(10);

    // Valid sale succeeds and voiding restores stock
    const okSale = await admin.agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        idempotencyKey: "sale-ok-001",
        lines: [
          { itemType: "Material", itemId: m1.id, qty: 4 },
          { itemType: "Material", itemId: m2.id, qty: 1 },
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

    const m1Restored = await Material.findById(m1.id).lean();
    expect(m1Restored.stock).toBe(10);

    // Selling a finished Yantra (which has no unit field) succeeds with default unit "pcs"
    const yantra = (
      await admin.agent
        .post("/api/v1/yantras")
        .set("X-CSRF-Token", admin.csrf)
        .send({
          name: "POS Yantra",
          sellingPrice: 1000,
          taxPercent: 12,
          stock: 5,
          materials: [{ materialId: m1.id, quantity: 1 }],
        })
    ).body.yantra;
    const yantraSale = await admin.agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", admin.csrf)
      .send({
        idempotencyKey: "sale-yantra-001",
        lines: [{ itemType: "Yantra", itemId: yantra.id, qty: 2 }],
      });
    expect(yantraSale.status).toBe(201);
    expect(yantraSale.body.sale.grandTotal).toBe(2240);
  });
});
