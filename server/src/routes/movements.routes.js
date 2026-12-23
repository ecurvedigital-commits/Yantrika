import { Router } from "express";
import * as controller from "../controllers/movements.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import {
  adjustStockSchema,
  createMovementSchema,
  deleteMovementsHistorySchema,
  idParamSchema,
  movementQuerySchema,
} from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), validate({ query: movementQuerySchema }), controller.list);
router.get("/export", authorize(...ROLE_GROUPS.staff), validate({ query: movementQuerySchema }), controller.exportCsv);
router.post("/", authorize(...ROLE_GROUPS.everyone), scanLimiter, validate({ body: createMovementSchema }), controller.create);
router.post("/adjust", authorize(...ROLE_GROUPS.staff), validate({ body: adjustStockSchema }), controller.adjust);
router.delete("/:id", authorize(...ROLE_GROUPS.admin), validate({ params: idParamSchema }), controller.removeOne);
router.delete("/", authorize(...ROLE_GROUPS.admin), validate({ query: deleteMovementsHistorySchema }), controller.removeBulk);

export default router;
