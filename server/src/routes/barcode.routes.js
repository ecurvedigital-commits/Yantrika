import { Router } from "express";
import * as controller from "../controllers/barcode.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import {
  assignBarcodeSchema,
  barcodeCodeParamSchema,
  barcodeImageParamSchema,
  barcodeImageQuerySchema,
  generateBarcodeSchema,
} from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/image/:itemType/:id", authorize(...ROLE_GROUPS.everyone), validate({ params: barcodeImageParamSchema, query: barcodeImageQuerySchema }), controller.image);
router.post("/assign", authorize(...ROLE_GROUPS.staff), validate({ body: assignBarcodeSchema }), controller.assign);
router.post("/generate", authorize(...ROLE_GROUPS.staff), validate({ body: generateBarcodeSchema }), controller.generate);
router.get("/:code", authorize(...ROLE_GROUPS.everyone), scanLimiter, validate({ params: barcodeCodeParamSchema }), controller.resolve);

export default router;
