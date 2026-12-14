import { getDashboardSummary } from "../services/dashboard.service.js";
import { getInventoryAlerts } from "../services/planning.service.js";
import { sendImage } from "../services/image.service.js";
import { isDatabaseReady } from "../config/db.js";

export async function summary(req, res) {
  res.json(await getDashboardSummary());
}

export async function alerts(req, res) {
  const items = await getInventoryAlerts();
  res.json({
    items,
    criticalCount: items.filter((a) => a.severity === "Critical").length,
    lowCount: items.filter((a) => a.severity === "Low").length,
  });
}

export async function getImage(req, res) {
  await sendImage(req.validated.params.id, req, res);
}

export function health(req, res) {
  res.json({ status: "ok", uptime: Math.round(process.uptime()) });
}

export async function ready(req, res) {
  const dbReady = await isDatabaseReady();
  if (!dbReady) return res.status(503).json({ status: "not_ready", db: "disconnected" });
  res.json({ status: "ready", db: "connected" });
}
