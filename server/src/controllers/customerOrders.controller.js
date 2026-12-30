import { contextFrom } from "../services/context.js";
import * as customerOrderService from "../services/customerOrder.service.js";

export async function list(req, res) {
  res.json(await customerOrderService.listCustomerOrders(req.validated.query));
}

export async function getOne(req, res) {
  res.json({ order: await customerOrderService.getCustomerOrder(req.validated.params.id) });
}

export async function create(req, res) {
  const order = await customerOrderService.createCustomerOrder(req.validated.body, contextFrom(req));
  res.status(201).json({ order });
}

export async function update(req, res) {
  const order = await customerOrderService.updateCustomerOrder(req.validated.params.id, req.validated.body, contextFrom(req));
  res.json({ order });
}

export async function deliver(req, res) {
  const order = await customerOrderService.deliverCustomerOrder(req.validated.params.id, req.validated.body, contextFrom(req));
  res.json({ order });
}

export async function remove(req, res) {
  res.json(await customerOrderService.deleteOrCancelCustomerOrder(req.validated.params.id, contextFrom(req)));
}

export async function produce(req, res) {
  res.json(await customerOrderService.sendCustomerOrderToProduction(req.validated.params.id, req.validated.body, contextFrom(req)));
}
