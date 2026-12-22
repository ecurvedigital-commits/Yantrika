import { contextFrom } from "../services/context.js";
import * as yantraService from "../services/yantra.service.js";

export async function list(req, res) {
  res.json(await yantraService.listYantras(req.validated.query));
}

export async function getOne(req, res) {
  res.json({ yantra: await yantraService.getYantra(req.validated.params.id) });
}

export async function create(req, res) {
  const yantra = await yantraService.createYantra(req.validated.body, contextFrom(req));
  res.status(201).json({ yantra });
}

export async function update(req, res) {
  const yantra = await yantraService.updateYantra(req.validated.params.id, req.validated.body, contextFrom(req));
  res.json({ yantra });
}

export async function remove(req, res) {
  const result = await yantraService.archiveYantra(req.validated.params.id, contextFrom(req));
  res.json(result);
}

export async function restore(req, res) {
  const yantra = await yantraService.restoreYantra(req.validated.params.id, contextFrom(req));
  res.json({ yantra });
}

export async function uploadImage(req, res) {
  const result = await yantraService.setYantraImage(req.validated.params.id, req.file, contextFrom(req));
  res.json(result);
}

export async function deleteImage(req, res) {
  await yantraService.deleteYantraImage(req.validated.params.id, contextFrom(req));
  res.status(204).end();
}
