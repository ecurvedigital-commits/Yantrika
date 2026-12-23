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

export async function exportCsv(req, res) {
  const date = new Date().toISOString().slice(0, 10);
  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="yantrika-sales-${date}.csv"`,
    "Cache-Control": "no-store",
  });
  await saleService.streamSalesCsv(req.validated.query, res);
}

export async function removeOne(req, res) {
  res.json(await saleService.deleteSaleHistory(req.validated.params.id, contextFrom(req)));
}

export async function removeBulk(req, res) {
  res.json(await saleService.deleteSalesHistoryBulk(req.validated.query, contextFrom(req)));
}
