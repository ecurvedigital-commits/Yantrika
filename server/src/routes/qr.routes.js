import { Router } from "express";
import * as controller from "../controllers/qr.controller.js";
import { authenticate, authorize, ROLE_GROUPS } from "../middleware/auth.js";
import { scanLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import { qrImageParamSchema, qrImageQuerySchema, qrTokenParamSchema } from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/:token/resolve", authorize(...ROLE_GROUPS.everyone), scanLimiter, validate({ params: qrTokenParamSchema }), controller.resolve);
router.get(
  "/:entityType/:id/image",
  authorize(...ROLE_GROUPS.everyone),
  validate({ params: qrImageParamSchema, query: qrImageQuerySchema }),
  controller.image,
);
router.post("/:token/regenerate", authorize(...ROLE_GROUPS.admin), validate({ params: qrTokenParamSchema }), controller.regenerateByToken);
router.post(
  "/:entityType/:id/regenerate",
  authorize(...ROLE_GROUPS.admin),
  validate({ params: qrImageParamSchema }),
  controller.regenerateByEntity,
);

export default router;
