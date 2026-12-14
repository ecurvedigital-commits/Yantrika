import { contextFrom } from "../services/context.js";
import * as receiptService from "../services/receipt.service.js";

export async function list(req, res) {
  res.json(await receiptService.listReceipts(req.validated.query));
}

export async function getOne(req, res) {
  res.json({ receipt: await receiptService.getReceipt(req.validated.params.id) });
}

export async function create(req, res) {
  const result = await receiptService.createReceipt(req.validated.body, contextFrom(req));
  res.status(result.replayed ? 200 : 201).json(result);
}
