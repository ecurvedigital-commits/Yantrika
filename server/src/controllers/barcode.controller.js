import { contextFrom } from "../services/context.js";
import * as barcodeService from "../services/barcode.service.js";

export async function resolve(req, res) {
  res.json(await barcodeService.resolveBarcode(req.validated.params.code));
}

export async function assign(req, res) {
  const item = await barcodeService.assignBarcode(req.validated.body, contextFrom(req));
  res.json({ item });
}

export async function generate(req, res) {
  const item = await barcodeService.generateItemBarcode(req.validated.body, contextFrom(req));
  res.json({ item });
}

export async function image(req, res) {
  const { itemType, id } = req.validated.params;
  const { format } = req.validated.query;
  const result = await barcodeService.renderBarcodeImage({ itemType, id, format });
  res.set({
    "Content-Type": result.contentType,
    "Cache-Control": "private, no-cache",
    "Cross-Origin-Resource-Policy": "same-site",
  });
  res.send(result.body);
}
