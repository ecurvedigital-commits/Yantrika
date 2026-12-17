import { Router } from "express";
import * as systemController from "../controllers/system.controller.js";
import * as customersController from "../controllers/customers.controller.js";
import { authenticate, authorize, requireAnyTab, requireTab, ROLE_GROUPS } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { customerAnalyticsQuerySchema } from "../validators/customer.schemas.js";
import authRoutes from "./auth.routes.js";
import barcodeRoutes from "./barcode.routes.js";
import customerOrdersRoutes from "./customerOrders.routes.js";
import customersRoutes from "./customers.routes.js";
import materialsRoutes from "./materials.routes.js";
import movementsRoutes from "./movements.routes.js";
import ordersRoutes from "./orders.routes.js";
import qrRoutes from "./qr.routes.js";
import receiptsRoutes from "./receipts.routes.js";
import salesRoutes from "./sales.routes.js";
import usersRoutes from "./users.routes.js";
import yantrasRoutes from "./yantras.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/barcode", barcodeRoutes);
router.use("/materials", materialsRoutes);
router.use("/yantras", yantrasRoutes);
router.use("/orders", authenticate, requireTab("orders"), ordersRoutes);
router.use("/customers", customersRoutes);
router.use("/customer-orders", customerOrdersRoutes);
router.get(
  "/analytics/customers",
  authenticate,
  authorize(...ROLE_GROUPS.everyone),
  requireTab("customer_analytics"),
  validate({ query: customerAnalyticsQuerySchema }),
  customersController.analytics,
);
router.use("/receipts", authenticate, requireAnyTab("receipts", "receive"), receiptsRoutes);
router.use("/sales", authenticate, requireAnyTab("sales", "pos"), salesRoutes);
router.use("/movements", authenticate, requireAnyTab("movements", "stocktake", "materials", "products", "receive"), movementsRoutes);
router.use("/qr", qrRoutes);
router.use("/users", usersRoutes);
router.get("/dashboard", authenticate, authorize(...ROLE_GROUPS.everyone), requireTab("dashboard"), systemController.summary);
router.get("/alerts", authenticate, authorize(...ROLE_GROUPS.everyone), requireTab("alerts"), systemController.alerts);

export default router;
