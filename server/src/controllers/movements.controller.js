import { contextFrom } from "../services/context.js";
import * as movementService from "../services/movement.service.js";

export async function list(req, res) {
  res.json(await movementService.listMovements(req.validated.query, contextFrom(req)));
}

export async function create(req, res) {
  const result = await movementService.recordMovement(req.validated.body, contextFrom(req));
  res.status(result.replayed ? 200 : 201).json(result);
}

export async function adjust(req, res) {
  const result = await movementService.adjustStock(req.validated.body, contextFrom(req));
  res.status(result.replayed ? 200 : 201).json(result);
}

export async function exportCsv(req, res) {
  const date = new Date().toISOString().slice(0, 10);
  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="yantrika-movements-${date}.csv"`,
    "Cache-Control": "no-store",
  });
  await movementService.streamMovementsCsv(req.validated.query, res);
}

export async function removeOne(req, res) {
  res.json(await movementService.deleteMovementHistory(req.validated.params.id, contextFrom(req)));
}

export async function removeBulk(req, res) {
  res.json(await movementService.deleteMovementsHistoryBulk(req.validated.query, contextFrom(req)));
}
