import { Router } from "express";
import * as controller from "../controllers/receipts.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import { createReceiptSchema, idParamSchema, paginationQuerySchema } from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), validate({ query: paginationQuerySchema }), controller.list);
router.get("/:id", authorize(...ROLE_GROUPS.everyone), validate({ params: idParamSchema }), controller.getOne);
router.post("/", authorize(...ROLE_GROUPS.everyone), scanLimiter, validate({ body: createReceiptSchema }), controller.create);

export default router;
