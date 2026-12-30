import { Router } from "express";
import * as controller from "../controllers/orders.controller.js";
import { authenticate, authorize, requireTab, ROLE_GROUPS } from "../middleware/auth.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import {
  clearOrderHistorySchema,
  createOrderSchema,
  idParamSchema,
  issueOrderMaterialsSchema,
  orderQuerySchema,
  orderStatusSchema,
  updateOrderSchema,
} from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), validate({ query: orderQuerySchema }), controller.list);
router.get("/:id", authorize(...ROLE_GROUPS.everyone), validate({ params: idParamSchema }), controller.getOne);
router.post("/", authorize(...ROLE_GROUPS.everyone), requireTab("orders_create"), validate({ body: createOrderSchema }), controller.create);
router.patch("/:id", authorize(...ROLE_GROUPS.staff), validate({ params: idParamSchema, body: updateOrderSchema }), controller.update);
router.delete("/history", authorize(...ROLE_GROUPS.admin), validate({ query: clearOrderHistorySchema }), controller.clearHistory);
router.delete("/:id/history", authorize(...ROLE_GROUPS.admin), validate({ params: idParamSchema }), controller.clearHistoryOne);
router.delete("/:id", authorize(...ROLE_GROUPS.admin), validate({ params: idParamSchema }), controller.remove);
router.post("/:id/status", authorize(...ROLE_GROUPS.staff), validate({ params: idParamSchema, body: orderStatusSchema }), controller.changeStatus);
router.post(
  "/:id/issue-materials",
  authorize(...ROLE_GROUPS.everyone),
  scanLimiter,
  validate({ params: idParamSchema, body: issueOrderMaterialsSchema }),
  controller.issueMaterials,
);

export default router;
