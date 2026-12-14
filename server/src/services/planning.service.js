import { Material } from "../models/Material.js";
import { Order, ACTIVE_STATUSES } from "../models/Order.js";
import { Yantra } from "../models/Yantra.js";
import { roundQty } from "./context.js";

/**
 * Server-side, authoritative copy of the client planning helpers in
 * client/src/data/inventory.js (getPlannedDemand / getInventoryAlerts).
 *
 * Demand = for every active order whose materials have not been issued yet,
 * order quantity x per-unit BOM quantity, summed per material.
 */
export async function getPlannedDemand({ excludeOrderId, session } = {}) {
  const match = { status: { $in: ACTIVE_STATUSES }, materialsIssuedAt: null };
  if (excludeOrderId) match._id = { $ne: excludeOrderId };

  const rows = await Order.aggregate([
    { $match: match },
    { $lookup: { from: Yantra.collection.name, localField: "yantraId", foreignField: "_id", as: "yantra", pipeline: [{ $project: { materials: 1 } }] } },
    { $unwind: "$yantra" },
    { $unwind: "$yantra.materials" },
    {
      $group: {
        _id: "$yantra.materials.materialId",
        demand: { $sum: { $multiply: ["$quantity", "$yantra.materials.quantity"] } },
      },
    },
  ]).session(session ?? null);

  return Object.fromEntries(rows.map((row) => [String(row._id), roundQty(row.demand)]));
}

export function suggestedReorder({ minimumStock, shortage, remaining }) {
  const targetStock = Math.max(minimumStock * 2, minimumStock + 1);
  return roundQty(Math.max(shortage, targetStock - remaining, 0));
}

/** Alerts: Critical when planned demand exceeds stock, Low when the remainder hits the reorder level. */
export async function getInventoryAlerts() {
  const [materials, demandByMaterial] = await Promise.all([
    Material.find({ archivedAt: null }, { name: 1, code: 1, unit: 1, stock: 1, minimumStock: 1, warehouse: 1, category: 1, specification: 1, image: 1 }).lean(),
    getPlannedDemand(),
  ]);

  return materials
    .flatMap((material) => {
      const demand = demandByMaterial[String(material._id)] ?? 0;
      const shortage = roundQty(Math.max(0, demand - material.stock));
      const remaining = roundQty(material.stock - demand);
      const belowMinimum = remaining <= material.minimumStock;
      if (shortage === 0 && !belowMinimum) return [];
      const { _id, ...rest } = material;
      return [
        {
          id: String(_id),
          ...rest,
          demand,
          shortage,
          remaining,
          severity: shortage > 0 || material.stock === 0 ? "Critical" : "Low",
          suggestedReorder: suggestedReorder({ minimumStock: material.minimumStock, shortage, remaining }),
        },
      ];
    })
    .sort((a, b) => (a.severity === b.severity ? b.shortage - a.shortage : a.severity === "Critical" ? -1 : 1));
}

/** Material requirements of one order against current stock and other planned demand. */
export async function getOrderRequirements(order, { session } = {}) {
  const yantra = await Yantra.findById(order.yantraId, { materials: 1, name: 1, code: 1 }).session(session ?? null).lean();
  if (!yantra) return [];
  const materials = await Material.find(
    { _id: { $in: yantra.materials.map((item) => item.materialId) } },
    { name: 1, code: 1, unit: 1, stock: 1, minimumStock: 1 },
  )
    .session(session ?? null)
    .lean();
  const byId = new Map(materials.map((material) => [String(material._id), material]));
  const otherDemand = await getPlannedDemand({ excludeOrderId: order._id, session });

  return yantra.materials.map((component) => {
    const material = byId.get(String(component.materialId));
    const required = roundQty(component.quantity * order.quantity);
    const available = material?.stock ?? 0;
    const plannedElsewhere = otherDemand[String(component.materialId)] ?? 0;
    return {
      materialId: String(component.materialId),
      code: material?.code ?? "",
      name: material?.name ?? "Unknown material",
      unit: material?.unit ?? "",
      perUnit: component.quantity,
      required,
      available,
      shortage: roundQty(Math.max(0, required - available)),
      plannedElsewhere,
      plannedShortage: roundQty(Math.max(0, required + plannedElsewhere - available)),
    };
  });
}
