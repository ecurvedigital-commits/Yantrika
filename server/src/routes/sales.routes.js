import { Router } from "express";
import * as controller from "../controllers/sales.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import { createSaleSchema, idParamSchema, saleQuerySchema, voidSaleSchema } from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), validate({ query: saleQuerySchema }), controller.list);
router.get("/:id", authorize(...ROLE_GROUPS.everyone), validate({ params: idParamSchema }), controller.getOne);
router.post("/", authorize(...ROLE_GROUPS.everyone), scanLimiter, validate({ body: createSaleSchema }), controller.create);
router.post("/:id/void", authorize(...ROLE_GROUPS.staff), validate({ params: idParamSchema, body: voidSaleSchema }), controller.voidOne);

export default router;
