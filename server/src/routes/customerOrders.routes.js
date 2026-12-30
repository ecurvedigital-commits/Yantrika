import { Router } from "express";
import * as controller from "../controllers/customerOrders.controller.js";
import { authenticate, authorize, requireAnyTab, ROLE_GROUPS } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/schemas.js";
import {
  createCustomerOrderSchema,
  customerOrderQuerySchema,
  deliverCustomerOrderSchema,
  produceCustomerOrderSchema,
  updateCustomerOrderSchema,
} from "../validators/customer.schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), requireAnyTab("orders", "customers", "customer_analytics"), validate({ query: customerOrderQuerySchema }), controller.list);
router.get("/:id", authorize(...ROLE_GROUPS.everyone), requireAnyTab("orders", "customers", "customer_analytics"), validate({ params: idParamSchema }), controller.getOne);
router.post("/", authorize(...ROLE_GROUPS.everyone), requireAnyTab("orders", "customers"), validate({ body: createCustomerOrderSchema }), controller.create);
router.patch("/:id", authorize(...ROLE_GROUPS.everyone), requireAnyTab("orders", "customers"), validate({ params: idParamSchema, body: updateCustomerOrderSchema }), controller.update);
router.post("/:id/deliver", authorize(...ROLE_GROUPS.everyone), requireAnyTab("orders", "customers"), validate({ params: idParamSchema, body: deliverCustomerOrderSchema }), controller.deliver);
router.post("/:id/produce", authorize(...ROLE_GROUPS.everyone), requireAnyTab("orders", "customers"), validate({ params: idParamSchema, body: produceCustomerOrderSchema }), controller.produce);
router.delete("/:id", authorize(...ROLE_GROUPS.everyone), requireAnyTab("orders", "customers"), validate({ params: idParamSchema }), controller.remove);

export default router;
