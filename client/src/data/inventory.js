export const initialInventory = {
  materials: [
    {
      id: "MAT-001",
      name: "Copper base plate",
      category: "Metal",
      specification: "6 × 6 in · 1.2 mm",
      unit: "pcs",
      stock: 42,
      minimumStock: 20,
      warehouse: "Main Godown A",
    },
    {
      id: "MAT-002",
      name: "Brass detail sheet",
      category: "Metal",
      specification: "4 × 4 in · 0.8 mm",
      unit: "pcs",
      stock: 125,
      minimumStock: 25,
      warehouse: "Rack B-12",
    },
    {
      id: "MAT-003",
      name: "Silver foil",
      category: "Finish",
      specification: "3 × 3 in · 0.2 mm",
      unit: "sheets",
      stock: 140,
      minimumStock: 20,
      warehouse: "Rack B-12",
    },
    {
      id: "MAT-004",
      name: "Red enamel",
      category: "Finish",
      specification: "Workshop grade",
      unit: "L",
      stock: 4,
      minimumStock: 1.5,
      warehouse: "Store C-04",
    },
    {
      id: "MAT-005",
      name: "Teak wood base",
      category: "Wood",
      specification: "6 × 6 in · 12 mm",
      unit: "pcs",
      stock: 75,
      minimumStock: 20,
      warehouse: "Main Godown A",
    },
    {
      id: "MAT-006",
      name: "Epoxy adhesive",
      category: "Consumable",
      specification: "Two-part, industrial grade",
      unit: "kg",
      stock: 18,
      minimumStock: 5,
      warehouse: "Store C-04",
    },
  ],
  yantras: [
    {
      id: "YTR-001",
      name: "Om Yantra",
      category: "Puja Yantra",
      dimensions: "6 × 6 in · 13 mm overall",
      description: "Layered Om design on a finished metal and wood base.",
      materials: [
        { materialId: "MAT-001", quantity: 1 },
        { materialId: "MAT-002", quantity: 1 },
        { materialId: "MAT-003", quantity: 1 },
        { materialId: "MAT-004", quantity: 0.03 },
        { materialId: "MAT-005", quantity: 1 },
        { materialId: "MAT-006", quantity: 0.15 },
      ],
    },
  ],
  orders: [
    {
      id: "ORD-001",
      yantraId: "YTR-001",
      quantity: 100,
      customer: "Demo customer",
      createdAt: "2026-11-24",
      status: "Open",
    },
  ],
};

export function getNextId(records, prefix) {
  const highestId = records.reduce((highest, record) => {
    const sequence = Number(record.id.split("-").at(-1));
    return Number.isFinite(sequence) ? Math.max(highest, sequence) : highest;
  }, 0);

  return `${prefix}-${String(highestId + 1).padStart(3, "0")}`;
}

export function getOrderRequirements(order, yantras, materials) {
  const yantra = yantras.find((item) => item.id === order.yantraId);
  if (!yantra) return [];

  return yantra.materials.map((component) => {
    const material = materials.find((item) => item.id === component.materialId);
    const required = component.quantity * order.quantity;
    const available = material?.stock ?? 0;

    return {
      materialId: component.materialId,
      name: material?.name ?? "Unknown material",
      unit: material?.unit ?? "",
      required,
      available,
      shortage: Math.max(0, required - available),
    };
  });
}

export function getPlannedDemand(orders, yantras) {
  return orders.reduce((demandByMaterial, order) => {
    if (order.status === "Completed" || order.status === "Cancelled") {
      return demandByMaterial;
    }

    const yantra = yantras.find((item) => item.id === order.yantraId);
    if (!yantra) return demandByMaterial;

    yantra.materials.forEach((component) => {
      demandByMaterial[component.materialId] =
        (demandByMaterial[component.materialId] ?? 0) +
        component.quantity * order.quantity;
    });

    return demandByMaterial;
  }, {});
}

export function getInventoryAlerts(materials, orders, yantras) {
  const plannedDemand = getPlannedDemand(orders, yantras);

  return materials.flatMap((material) => {
    const demand = plannedDemand[material.id] ?? 0;
    const shortage = Math.max(0, demand - material.stock);
    const remaining = material.stock - demand;
    const belowMinimum = remaining <= material.minimumStock;

    if (shortage === 0 && !belowMinimum) return [];

    return [
      {
        ...material,
        demand,
        shortage,
        remaining,
        severity: shortage > 0 || material.stock === 0 ? "Critical" : "Low",
      },
    ];
  });
}

export function formatQuantity(value) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value);
}
