import { contextFrom } from "../services/context.js";
import * as orderService from "../services/order.service.js";

export async function list(req, res) {
  res.json(await orderService.listOrders(req.validated.query));
}

export async function getOne(req, res) {
  res.json({ order: await orderService.getOrder(req.validated.params.id) });
}

export async function create(req, res) {
  const order = await orderService.createOrder(req.validated.body, contextFrom(req));
  res.status(201).json({ order });
}

export async function update(req, res) {
  const order = await orderService.updateOrder(req.validated.params.id, req.validated.body, contextFrom(req));
  res.json({ order });
}

export async function remove(req, res) {
  await orderService.deleteOrder(req.validated.params.id, contextFrom(req));
  res.status(204).end();
}

export async function clearHistory(req, res) {
  res.json(await orderService.clearOrderHistory({ status: req.validated.query.status }, contextFrom(req)));
}

export async function clearHistoryOne(req, res) {
  res.json(await orderService.clearOrderHistory({ id: req.validated.params.id }, contextFrom(req)));
}

export async function changeStatus(req, res) {
  const order = await orderService.changeOrderStatus(req.validated.params.id, req.validated.body.status, contextFrom(req), req.validated.body.quantity);
  res.json({ order });
}

export async function issueMaterials(req, res) {
  const order = await orderService.issueOrderMaterials(req.validated.params.id, req.validated.body, contextFrom(req));
  res.status(order.replayed ? 200 : 201).json({ order, replayed: order.replayed });
}
