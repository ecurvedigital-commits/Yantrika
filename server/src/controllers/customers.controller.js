import { contextFrom } from "../services/context.js";
import * as customerService from "../services/customer.service.js";
import { generateCustomerReceiptPdf } from "../services/customerReceipt.service.js";
import { getCustomerAnalytics } from "../services/customerAnalytics.service.js";

export async function list(req, res) {
  res.json(await customerService.listCustomers(req.validated.query));
}

export async function getOne(req, res) {
  res.json(await customerService.getCustomerDetail(req.validated.params.id));
}

export async function create(req, res) {
  const result = await customerService.createCustomer(req.validated.body, contextFrom(req));
  res.status(201).json(result);
}

export async function update(req, res) {
  const result = await customerService.updateCustomer(req.validated.params.id, req.validated.body, contextFrom(req));
  res.json(result);
}

export async function remove(req, res) {
  res.json(await customerService.deleteOrArchiveCustomer(req.validated.params.id, contextFrom(req)));
}

export async function restore(req, res) {
  const customer = await customerService.restoreCustomer(req.validated.params.id, contextFrom(req));
  res.json({ customer });
}

export async function receipt(req, res) {
  const { buffer, filename } = await generateCustomerReceiptPdf(req.validated.params.id, req.validated.query);
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Content-Length": buffer.length,
    "Cache-Control": "no-store",
  });
  res.send(buffer);
}

export async function analytics(req, res) {
  res.json(await getCustomerAnalytics(req.validated.query));
}
