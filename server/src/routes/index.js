import { Router } from "express";
import * as systemController from "../controllers/system.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import authRoutes from "./auth.routes.js";
import barcodeRoutes from "./barcode.routes.js";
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
router.use("/orders", ordersRoutes);
router.use("/receipts", receiptsRoutes);
router.use("/sales", salesRoutes);
router.use("/movements", movementsRoutes);
router.use("/qr", qrRoutes);
router.use("/users", usersRoutes);
router.get("/dashboard", authenticate, authorize(...ROLE_GROUPS.everyone), systemController.summary);
router.get("/alerts", authenticate, authorize(...ROLE_GROUPS.everyone), systemController.alerts);

export default router;
