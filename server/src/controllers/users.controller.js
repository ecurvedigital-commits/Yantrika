import { contextFrom } from "../services/context.js";
import * as userService from "../services/user.service.js";

export async function list(req, res) {
  res.json(await userService.listUsers(req.validated.query));
}

export async function dealers(req, res) {
  res.json({ items: await userService.listDealers() });
}

export async function create(req, res) {
  const user = await userService.createUser(req.validated.body, contextFrom(req));
  res.status(201).json({ user });
}

export async function update(req, res) {
  const user = await userService.updateUser(req.validated.params.id, req.validated.body, contextFrom(req));
  res.json({ user });
}

export async function resetPassword(req, res) {
  await userService.resetPassword(req.validated.params.id, req.validated.body.password, contextFrom(req));
  res.json({ ok: true });
}

export async function remove(req, res) {
  res.json(await userService.deleteUser(req.validated.params.id, contextFrom(req)));
}
