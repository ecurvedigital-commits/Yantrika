import { contextFrom } from "../services/context.js";
import * as qrService from "../services/qr.service.js";

export async function resolve(req, res) {
  const data = await qrService.resolveToken(req.validated.params.token, { ...contextFrom(req), log: req.log });
  res.json(data);
}

export async function image(req, res) {
  const { entityType, id } = req.validated.params;
  const { format } = req.validated.query;
  const result = await qrService.qrImage(entityType, id, format);
  res.set({
    "Content-Type": result.contentType,
    "Cache-Control": "private, no-cache",
    ETag: result.etag,
    "Cross-Origin-Resource-Policy": "same-site",
  });
  if (req.get("if-none-match") === result.etag) return res.status(304).end();
  res.send(result.body);
}

export async function regenerateByToken(req, res) {
  const result = await qrService.regenerateByToken(req.validated.params.token, contextFrom(req));
  res.json(result);
}

export async function regenerateByEntity(req, res) {
  const { entityType, id } = req.validated.params;
  const result = await qrService.regenerateByEntity(entityType, id, contextFrom(req));
  res.json(result);
}
