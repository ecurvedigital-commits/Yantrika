import { Router } from "express";
import * as controller from "../controllers/customers.controller.js";
import { authenticate, authorize, requireAnyTab, requireTab, ROLE_GROUPS } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/schemas.js";
import { createCustomerSchema, customerQuerySchema, receiptQuerySchema, updateCustomerSchema } from "../validators/customer.schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), requireAnyTab("customers", "orders", "customer_analytics", "pos"), validate({ query: customerQuerySchema }), controller.list);
router.get("/:id", authorize(...ROLE_GROUPS.everyone), requireAnyTab("customers", "orders", "customer_analytics"), validate({ params: idParamSchema }), controller.getOne);
router.get("/:id/receipt", authorize(...ROLE_GROUPS.everyone), requireAnyTab("customers", "orders"), validate({ params: idParamSchema, query: receiptQuerySchema }), controller.receipt);
router.post("/", authorize(...ROLE_GROUPS.everyone), requireTab("customers"), validate({ body: createCustomerSchema }), controller.create);
router.patch("/:id", authorize(...ROLE_GROUPS.everyone), requireTab("customers"), validate({ params: idParamSchema, body: updateCustomerSchema }), controller.update);
router.delete("/:id", authorize(...ROLE_GROUPS.everyone), requireTab("customers"), validate({ params: idParamSchema }), controller.remove);
router.post("/:id/restore", authorize(...ROLE_GROUPS.everyone), requireTab("customers"), validate({ params: idParamSchema }), controller.restore);

export default router;
