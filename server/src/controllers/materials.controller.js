import { contextFrom } from "../services/context.js";
import * as materialService from "../services/material.service.js";

export async function list(req, res) {
  res.json(await materialService.listMaterials(req.validated.query));
}

export async function getOne(req, res) {
  res.json({ material: await materialService.getMaterial(req.validated.params.id) });
}

export async function create(req, res) {
  const material = await materialService.createMaterial(req.validated.body, contextFrom(req));
  res.status(201).json({ material });
}

export async function update(req, res) {
  const material = await materialService.updateMaterial(req.validated.params.id, req.validated.body, contextFrom(req));
  res.json({ material });
}

export async function remove(req, res) {
  const result = await materialService.archiveMaterial(req.validated.params.id, contextFrom(req));
  res.json(result);
}

export async function restore(req, res) {
  const material = await materialService.restoreMaterial(req.validated.params.id, contextFrom(req));
  res.json({ material });
}

export async function uploadImage(req, res) {
  const result = await materialService.setMaterialImage(req.validated.params.id, req.file, contextFrom(req));
  res.json(result);
}

export async function deleteImage(req, res) {
  await materialService.deleteMaterialImage(req.validated.params.id, contextFrom(req));
  res.status(204).end();
}
