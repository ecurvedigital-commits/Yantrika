import bcrypt from "bcrypt";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { getEnv } from "../src/config/env.js";
import { logger } from "../src/config/logger.js";
import { Counter, Material, Order, StockMovement, User, Yantra } from "../src/models/index.js";
import { generateCode128 } from "../src/utils/barcode.js";

const SAMPLE_MATERIALS = [
  {
    code: "MAT-001",
    sku: "SKU-COP-15",
    barcode: generateCode128("MAT", 1),
    barcodeType: "CODE128",
    name: "Copper Plate",
    category: "Metal",
    specification: "15 cm x 15 cm, 18 gauge",
    unit: "pcs",
    costPrice: 120,
    sellingPrice: 180,
    taxPercent: 18,
    stock: 140,
    minimumStock: 80,
    warehouse: "Main Godown A",
  },
  {
    code: "MAT-002",
    sku: "SKU-BRS-10",
    barcode: generateCode128("MAT", 2),
    barcodeType: "CODE128",
    name: "Brass Sheet",
    category: "Metal",
    specification: "10 cm x 10 cm, 20 gauge",
    unit: "pcs",
    costPrice: 85,
    sellingPrice: 130,
    taxPercent: 18,
    stock: 95,
    minimumStock: 60,
    warehouse: "Main Godown A",
  },
  {
    code: "MAT-003",
    sku: "SKU-SLV-10",
    barcode: generateCode128("MAT", 3),
    barcodeType: "CODE128",
    name: "Silver Foil",
    category: "Foil",
    specification: "Fine 10 cm square leaf",
    unit: "sheets",
    costPrice: 45,
    sellingPrice: 75,
    taxPercent: 12,
    stock: 80,
    minimumStock: 50,
    warehouse: "Vault Rack 2",
  },
  {
    code: "MAT-004",
    sku: "SKU-ENM-RD",
    barcode: generateCode128("MAT", 4),
    barcodeType: "CODE128",
    name: "Red Enamel",
    category: "Finish",
    specification: "High-gloss protective resin",
    unit: "ml",
    costPrice: 2,
    sellingPrice: 4,
    taxPercent: 18,
    stock: 800,
    minimumStock: 400,
    warehouse: "Finish Bay",
  },
  {
    code: "MAT-005",
    sku: "SKU-TEK-18",
    barcode: generateCode128("MAT", 5),
    barcodeType: "CODE128",
    name: "Teak Wood Base",
    category: "Base",
    specification: "18 cm x 18 cm, beveled",
    unit: "pcs",
    costPrice: 150,
    sellingPrice: 240,
    taxPercent: 12,
    stock: 65,
    minimumStock: 40,
    warehouse: "Timber Rack B",
  },
  {
    code: "MAT-006",
    sku: "SKU-EPX-CL",
    barcode: generateCode128("MAT", 6),
    barcodeType: "CODE128",
    name: "Protective Epoxy",
    category: "Finish",
    specification: "Clear two-part seal",
    unit: "ml",
    costPrice: 3,
    sellingPrice: 5,
    taxPercent: 18,
    stock: 1500,
    minimumStock: 500,
    warehouse: "Finish Bay",
  },
];

async function seed() {
  const env = getEnv();
  await connectDatabase();

  const adminUserId = (process.env.SEED_ADMIN_USER_ID || "VASU001").toUpperCase();
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "vasu@yantrika.in").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Yantrika@123";
  const adminName = process.env.SEED_ADMIN_NAME || "Vasu Sharma";

  let admin = await User.findOne({ userId: adminUserId });
  if (!admin) {
    admin = await User.create({
      name: adminName,
      email: adminEmail,
      userId: adminUserId,
      passwordHash: await bcrypt.hash(adminPassword, env.BCRYPT_COST),
      role: "admin",
      isActive: true,
    });
    logger.info({ userId: admin.userId }, "Seeded admin user");
  }

  const demoAccounts = [
    {
      name: "Meera Nair",
      email: "meera@yantrika.in",
      userId: "MGR001",
      password: process.env.SEED_MANAGER_PASSWORD || "Manager@1234",
      role: "manager",
    },
    {
      name: "Asha Patel",
      email: "asha@yantrika.in",
      userId: "CSH001",
      password: process.env.SEED_CASHIER_PASSWORD || "Cashier@1234",
      role: "cashier",
    },
    {
      name: "Rohan Verma",
      email: "rohan@yantrika.in",
      userId: "DLR001",
      password: process.env.SEED_DEALER_PASSWORD || "Dealer@12345",
      role: "dealer",
    },
  ];

  for (const account of demoAccounts) {
    const exists = await User.exists({ userId: account.userId });
    if (!exists) {
      await User.create({
        name: account.name,
        email: account.email,
        userId: account.userId,
        passwordHash: await bcrypt.hash(account.password, env.BCRYPT_COST),
        role: account.role,
        isActive: true,
      });
      logger.info({ userId: account.userId, role: account.role }, "Seeded user");
    }
  }

  const existingMaterials = await Material.countDocuments();
  if (existingMaterials === 0) {
    const createdMaterials = await Material.insertMany(SAMPLE_MATERIALS);
    const byCode = new Map(createdMaterials.map((m) => [m.code, m]));

    await StockMovement.insertMany(
      createdMaterials.map((m) => ({
        itemType: "Material",
        materialId: m._id,
        type: "INBOUND",
        quantity: m.stock,
        balanceAfter: m.stock,
        refType: "Manual",
        note: "Initial workshop stock (seed)",
        performedBy: admin._id,
        idempotencyKey: `seed:init:${m.code}`,
      })),
    );
    await Counter.findOneAndUpdate({ _id: "MAT" }, { $set: { seq: createdMaterials.length } }, { upsert: true });
    await Counter.findOneAndUpdate({ _id: "BC_MAT" }, { $set: { seq: createdMaterials.length } }, { upsert: true });

    const omYantra = await Yantra.create({
      code: "YTR-001",
      sku: "SKU-OM-YTR",
      barcode: generateCode128("PRD", 1),
      barcodeType: "CODE128",
      name: "Om Yantra",
      category: "Puja Yantra",
      size: "18 cm x 18 cm",
      description: "Sacred geometric Om Yantra crafted on copper, brass, and teak wood base with protective enamel seal.",
      costPrice: 520,
      sellingPrice: 1199,
      taxPercent: 12,
      stock: 25,
      materials: [
        { materialId: byCode.get("MAT-001")._id, quantity: 1 },
        { materialId: byCode.get("MAT-002")._id, quantity: 1 },
        { materialId: byCode.get("MAT-003")._id, quantity: 1 },
        { materialId: byCode.get("MAT-004")._id, quantity: 5 },
        { materialId: byCode.get("MAT-005")._id, quantity: 1 },
        { materialId: byCode.get("MAT-006")._id, quantity: 10 },
      ],
    });
    await Counter.findOneAndUpdate({ _id: "YTR" }, { $set: { seq: 1 } }, { upsert: true });
    await Counter.findOneAndUpdate({ _id: "BC_PRD" }, { $set: { seq: 1 } }, { upsert: true });

    await Order.create({
      orderNumber: "ORD-001",
      barcode: "ORD-001",
      yantraId: omYantra._id,
      quantity: 100,
      customer: "Kashi Temple Trust",
      status: "Open",
      createdBy: admin._id,
    });
    await Counter.findOneAndUpdate({ _id: "ORD" }, { $set: { seq: 1 } }, { upsert: true });

    logger.info("Seeded sample materials with EAN-13 barcodes, Om Yantra (YNT-YTR-000001), and ORD-001");
  } else {
    logger.info({ existingMaterials }, "Materials already present; skipped sample inventory seed");
  }

  await disconnectDatabase();
}

seed().catch(async (err) => {
  logger.error({ err }, "Seed failed");
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
