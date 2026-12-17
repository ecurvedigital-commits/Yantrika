import { Router } from "express";
import * as controller from "../controllers/users.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { createUserSchema, idParamSchema, resetUserPasswordSchema, updateUserSchema, userQuerySchema } from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/dealers", authorize(...ROLE_GROUPS.everyone), controller.dealers);
router.get("/", authorize(...ROLE_GROUPS.admin), validate({ query: userQuerySchema }), controller.list);
router.post("/", authorize(...ROLE_GROUPS.admin), validate({ body: createUserSchema }), controller.create);
router.patch("/:id", authorize(...ROLE_GROUPS.admin), validate({ params: idParamSchema, body: updateUserSchema }), controller.update);
router.post(
  "/:id/password",
  authorize(...ROLE_GROUPS.admin),
  validate({ params: idParamSchema, body: resetUserPasswordSchema }),
  controller.resetPassword,
);
router.delete("/:id", authorize(...ROLE_GROUPS.admin), validate({ params: idParamSchema }), controller.remove);

export default router;
