import { Router } from "express";
import * as controller from "../controllers/materials.controller.js";
import { authenticate, authorize, requireAnyTab, requireTab, ROLE_GROUPS } from "../middleware/auth.js";
import { uploadLimiter } from "../middleware/rateLimit.js";
import { imageUpload } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import { createMaterialSchema, idParamSchema, materialQuerySchema, updateMaterialSchema } from "../validators/schemas.js";

const router = Router();
router.use(authenticate);

router.get("/", authorize(...ROLE_GROUPS.everyone), requireAnyTab("materials", "yantras", "orders", "receive", "stocktake", "customers"), validate({ query: materialQuerySchema }), controller.list);
router.get("/:id", authorize(...ROLE_GROUPS.everyone), requireAnyTab("materials", "yantras", "orders", "receive", "stocktake", "customers"), validate({ params: idParamSchema }), controller.getOne);
router.post("/", authorize(...ROLE_GROUPS.staff), requireTab("materials"), validate({ body: createMaterialSchema }), controller.create);
router.patch("/:id", authorize(...ROLE_GROUPS.staff), requireTab("materials"), validate({ params: idParamSchema, body: updateMaterialSchema }), controller.update);
router.delete("/:id", authorize(...ROLE_GROUPS.staff), requireTab("materials"), validate({ params: idParamSchema }), controller.remove);
router.post("/:id/restore", authorize(...ROLE_GROUPS.staff), requireTab("materials"), validate({ params: idParamSchema }), controller.restore);

router.post(
  "/:id/image",
  authorize(...ROLE_GROUPS.staff),
  uploadLimiter,
  validate({ params: idParamSchema }),
  imageUpload,
  controller.uploadImage,
);
router.delete("/:id/image", authorize(...ROLE_GROUPS.staff), validate({ params: idParamSchema }), controller.deleteImage);

export default router;
