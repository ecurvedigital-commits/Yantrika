import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { PageHeader, PrimaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

export default function Labels() {
  const [filter, setFilter] = useState("all");
  const [size, setSize] = useState("50x25");
  const [copies, setCopies] = useState(1);

  const materials = useQuery({ queryKey: ["materials", "labels"], queryFn: () => api.materials.list({ limit: 100 }) });
  const yantras = useQuery({ queryKey: ["yantras", "labels"], queryFn: () => api.yantras.list({ limit: 100 }) });
  const orders = useQuery({ queryKey: ["orders", "labels"], queryFn: () => api.orders.list({ limit: 100 }) });

  if (materials.isLoading || yantras.isLoading || orders.isLoading) return <PageSkeleton />;

  const items = [
    ...(filter === "all" || filter === "material"
      ? (materials.data?.items || []).map((m) => ({
          type: "material",
          id: m.id,
          code: m.code,
          barcode: m.barcode,
          name: m.name,
          spec: m.specification || m.warehouse,
          price: m.sellingPrice ?? 0,
        }))
      : []),
    ...(filter === "all" || filter === "yantra"
      ? (yantras.data?.items || []).map((y) => ({
          type: "yantra",
          id: y.id,
          code: y.code,
          barcode: y.barcode,
          name: y.name,
          spec: y.size || "Puja Yantra",
          price: y.sellingPrice ?? 0,
        }))
      : []),
    ...(filter === "all" || filter === "order"
      ? (orders.data?.items || []).map((o) => ({
          type: "order",
          id: o.id,
          code: o.orderNumber,
          barcode: o.barcode || o.orderNumber,
          name: o.yantra?.name || o.orderNumber,
          spec: `${o.quantity} units · ${o.customer}`,
          price: 0,
        }))
      : []),
  ];

  const cardSizeClass =
    size === "38x25"
      ? "w-[38mm] min-h-[25mm] p-1.5 text-[9px]"
      : size === "50x25"
        ? "w-[50mm] min-h-[25mm] p-2 text-[10px]"
        : "p-4 text-xs";

  const expanded = items.flatMap((item) =>
    Array.from({ length: copies }, (_, copyIdx) => ({ ...item, copyKey: `${item.type}-${item.id}-${copyIdx}` })),
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <div className="no-print space-y-4">
        <PageHeader
          eyebrow="Barcode Print Center"
          title="Printable Barcode Labels"
          description="Supports 50x25mm and 38x25mm thermal printers as well as A4 label sheets."
          action={
            <PrimaryButton onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print all ({expanded.length})
            </PrimaryButton>
          }
        />

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "All items" },
              { id: "material", label: "Materials" },
              { id: "yantra", label: "Yantras" },
              { id: "order", label: "Orders" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  filter === tab.id
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                    : "glass-panel text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select className="form-field max-w-[180px]" value={size} onChange={(e) => setSize(e.target.value)} aria-label="Label size">
              <option value="50x25">50 × 25 mm Thermal</option>
              <option value="38x25">38 × 25 mm Thermal</option>
              <option value="a4">A4 Sheet Grid</option>
            </select>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              Copies:
              <input
                type="number"
                min="1"
                max="20"
                className="form-field w-20"
                value={copies}
                onChange={(e) => setCopies(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
              />
            </label>
          </div>
        </div>
      </div>

      <div className={`print-grid ${size === "a4" ? "grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4" : "flex flex-wrap gap-3"}`}>
        {expanded.map((item) => (
          <div
            key={item.copyKey}
            className={`print-card flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-white text-center text-slate-900 ${cardSizeClass}`}
          >
            <p className="line-clamp-1 font-extrabold">{item.name}</p>
            {item.spec ? <p className="line-clamp-1 text-[0.85em] text-slate-500">{item.spec}</p> : null}
            <img
              src={api.barcode.imageUrl(item.type, item.id, "svg")}
              alt={`Barcode ${item.barcode}`}
              loading="lazy"
              className="my-1 max-h-14 w-full object-contain"
            />
            <div className="flex w-full items-center justify-between gap-2 font-mono text-[0.85em] font-bold">
              <span>{item.code}</span>
              {item.price > 0 ? <span>{formatInr(item.price)}</span> : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
