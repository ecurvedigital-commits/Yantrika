import { Router } from "express";
import * as controller from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { loginAccountLimiter, loginIpLimiter, loginSlowDown, refreshLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import { changePasswordSchema, loginSchema } from "../validators/schemas.js";

const router = Router();

router.post(
  "/login",
  loginIpLimiter,
  loginSlowDown,
  validate({ body: loginSchema }),
  loginAccountLimiter,
  controller.login,
);
router.post("/refresh", refreshLimiter, controller.refresh);
router.post("/logout", controller.logout);
router.get("/me", authenticate, controller.me);
router.post("/password", authenticate, validate({ body: changePasswordSchema }), controller.changePassword);

export default router;
