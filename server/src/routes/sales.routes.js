import { Router } from "express";
import * as controller from "../controllers/sales.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import {
  createSaleSchema,
  deleteSalesHistorySchema,
  idParamSchema,
  saleQuerySchema,
  voidSaleSchema,
} from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), validate({ query: saleQuerySchema }), controller.list);
router.get("/export", authorize(...ROLE_GROUPS.staff), validate({ query: saleQuerySchema }), controller.exportCsv);
router.get("/:id", authorize(...ROLE_GROUPS.everyone), validate({ params: idParamSchema }), controller.getOne);
router.post("/", authorize(...ROLE_GROUPS.everyone), scanLimiter, validate({ body: createSaleSchema }), controller.create);
router.post("/:id/void", authorize(...ROLE_GROUPS.staff), validate({ params: idParamSchema, body: voidSaleSchema }), controller.voidOne);
router.delete("/:id", authorize(...ROLE_GROUPS.admin), validate({ params: idParamSchema }), controller.removeOne);
router.delete("/", authorize(...ROLE_GROUPS.admin), validate({ query: deleteSalesHistorySchema }), controller.removeBulk);

export default router;
