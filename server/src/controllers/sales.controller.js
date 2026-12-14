import { contextFrom } from "../services/context.js";
import * as saleService from "../services/sale.service.js";

export async function list(req, res) {
  res.json(await saleService.listSales(req.validated.query));
}

export async function getOne(req, res) {
  res.json({ sale: await saleService.getSale(req.validated.params.id) });
}

export async function create(req, res) {
  const result = await saleService.createSale(req.validated.body, contextFrom(req));
  res.status(result.replayed ? 200 : 201).json(result);
}

export async function voidOne(req, res) {
  const sale = await saleService.voidSale(req.validated.params.id, req.validated.body.reason, contextFrom(req));
  res.json({ sale });
}
