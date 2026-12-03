import { useMemo, useState } from "react";
import Modal from "../components/Modal";
import PageHeader, {
  Panel,
  PrimaryButton,
  StatusBadge,
} from "../components/PageHeader";
import { useInventory } from "../context/useInventory";
import { formatQuantity, getNextId } from "../data/inventory";

const blankMaterial = {
  name: "",
  category: "Metal",
  specification: "",
  unit: "pcs",
  stock: "",
  minimumStock: "",
  warehouse: "Main Godown A",
};

function Materials() {
  const { inventory, setInventory } = useInventory();
  const [query, setQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [form, setForm] = useState(blankMaterial);
  const [restockAmount, setRestockAmount] = useState("");
  const [error, setError] = useState("");

  const filteredMaterials = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return inventory.materials.filter((material) =>
      [
        material.id,
        material.name,
        material.category,
        material.specification,
        material.warehouse,
      ].some((value) => value.toLowerCase().includes(normalizedQuery)),
    );
  }, [inventory.materials, query]);

  const openAddForm = () => {
    setForm(blankMaterial);
    setError("");
    setShowAddForm(true);
  };

  const saveMaterial = (event) => {
    event.preventDefault();
    setError("");
    const stock = Number(form.stock);
    const minimumStock = Number(form.minimumStock);

    if (!form.name.trim() || !form.specification.trim() || !form.unit.trim()) {
      setError("Enter the material name, size/specification, and unit.");
      return;
    }
    if (!Number.isFinite(stock) || stock < 0 || !Number.isFinite(minimumStock) || minimumStock < 0) {
      setError("Stock and reorder level must be zero or a positive number.");
      return;
    }

    const material = {
      ...form,
      id: getNextId(inventory.materials, "MAT"),
      name: form.name.trim(),
      specification: form.specification.trim(),
      stock,
      minimumStock,
    };
    setInventory((current) => ({
      ...current,
      materials: [material, ...current.materials],
    }));
    setShowAddForm(false);
  };

  const receiveStock = (event) => {
    event.preventDefault();
    const amount = Number(restockAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a quantity greater than zero.");
      return;
    }

    setInventory((current) => ({
      ...current,
      materials: current.materials.map((material) =>
        material.id === selectedMaterial.id
          ? { ...material, stock: material.stock + amount }
          : material,
      ),
    }));
    setSelectedMaterial(null);
    setRestockAmount("");
    setError("");
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader
        action={
          <PrimaryButton onClick={openAddForm}>+ Add material</PrimaryButton>
        }
        description="Every raw material has a unique ID, size/specification, unit, stock level, and reorder threshold."
        eyebrow="Raw material store"
        title="Materials inventory"
      />

      <section className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          {
            label: "Material types",
            value: inventory.materials.length,
            tone: "text-slate-900",
          },
          {
            label: "Below reorder level",
            value: inventory.materials.filter(
              (material) => material.stock <= material.minimumStock,
            ).length,
            tone: "text-amber-700",
          },
          {
            label: "Out of stock",
            value: inventory.materials.filter((material) => material.stock === 0)
              .length,
            tone: "text-rose-700",
          },
        ].map((stat) => (
          <Panel className="p-4" key={stat.label}>
            <p className="text-xs font-medium text-slate-500">{stat.label}</p>
            <p className={`mt-2 text-2xl font-bold ${stat.tone}`}>{stat.value}</p>
          </Panel>
        ))}
      </section>

      <Panel className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Material catalogue</h2>
            <p className="mt-1 text-xs text-slate-500">
              {filteredMaterials.length} of {inventory.materials.length} materials
            </p>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <span className="sr-only">Search materials</span>
            <svg
              aria-hidden="true"
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.7" />
              <path d="m16 16 4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
            </svg>
            <input
              className="form-field pl-9"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or material ID..."
              value={query}
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Material ID</th>
                <th className="px-4 py-3.5 font-semibold">Material</th>
                <th className="px-4 py-3.5 font-semibold">Size / specification</th>
                <th className="px-4 py-3.5 font-semibold">Stock</th>
                <th className="px-4 py-3.5 font-semibold">Reorder at</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMaterials.map((material) => {
                const lowStock = material.stock <= material.minimumStock;
                return (
                  <tr className="hover:bg-indigo-50/20" key={material.id}>
                    <td className="whitespace-nowrap px-5 py-4 font-mono font-semibold text-indigo-700">
                      {material.id}
                    </td>
                    <td className="px-4 py-4">
                      <span className="block font-semibold text-slate-800">
                        {material.name}
                      </span>
                      <span className="mt-1 block text-[10px] text-slate-400">
                        {material.category} · {material.warehouse}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-600">{material.specification}</td>
                    <td className="whitespace-nowrap px-4 py-4 font-semibold text-slate-800">
                      {formatQuantity(material.stock)} {material.unit}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-500">
                      {formatQuantity(material.minimumStock)} {material.unit}
                    </td>
                    <td className="px-4 py-4">
                      {material.stock === 0 ? (
                        <StatusBadge tone="danger">Out of stock</StatusBadge>
                      ) : lowStock ? (
                        <StatusBadge tone="warning">Reorder</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">In stock</StatusBadge>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-indigo-700 hover:border-indigo-200 hover:bg-indigo-50"
                        onClick={() => {
                          setSelectedMaterial(material);
                          setRestockAmount("");
                          setError("");
                        }}
                        type="button"
                      >
                        Receive stock
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!filteredMaterials.length && (
                <tr>
                  <td className="px-5 py-10 text-center text-sm text-slate-500" colSpan="7">
                    No materials match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {showAddForm && (
        <Modal
          description="Add a material to the catalogue. Yantrika assigns its unique material ID automatically."
          onClose={() => setShowAddForm(false)}
          title="Add material"
        >
          <form className="space-y-4" onSubmit={saveMaterial}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className="form-label">Material name</span>
                <input
                  autoFocus
                  className="form-field"
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Copper sheet"
                  required
                  value={form.name}
                />
              </label>
              <label>
                <span className="form-label">Category</span>
                <input
                  className="form-field"
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                  placeholder="Metal"
                  required
                  value={form.category}
                />
              </label>
              <label className="sm:col-span-2">
                <span className="form-label">Size / specification</span>
                <input
                  className="form-field"
                  onChange={(event) =>
                    setForm({ ...form, specification: event.target.value })
                  }
                  placeholder="e.g. 6 × 6 in · 1.2 mm"
                  required
                  value={form.specification}
                />
              </label>
              <label>
                <span className="form-label">Stock unit</span>
                <input
                  className="form-field"
                  onChange={(event) => setForm({ ...form, unit: event.target.value })}
                  placeholder="pcs, kg, L, m..."
                  required
                  value={form.unit}
                />
              </label>
              <label>
                <span className="form-label">Warehouse / location</span>
                <input
                  className="form-field"
                  onChange={(event) =>
                    setForm({ ...form, warehouse: event.target.value })
                  }
                  required
                  value={form.warehouse}
                />
              </label>
              <label>
                <span className="form-label">Opening stock</span>
                <input
                  className="form-field"
                  min="0"
                  onChange={(event) => setForm({ ...form, stock: event.target.value })}
                  required
                  step="0.01"
                  type="number"
                  value={form.stock}
                />
              </label>
              <label>
                <span className="form-label">Reorder level</span>
                <input
                  className="form-field"
                  min="0"
                  onChange={(event) =>
                    setForm({ ...form, minimumStock: event.target.value })
                  }
                  required
                  step="0.01"
                  type="number"
                  value={form.minimumStock}
                />
              </label>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                onClick={() => setShowAddForm(false)}
                type="button"
              >
                Cancel
              </button>
              <PrimaryButton type="submit">Save material</PrimaryButton>
            </div>
          </form>
        </Modal>
      )}

      {selectedMaterial && (
        <Modal
          description={`${selectedMaterial.id} · ${selectedMaterial.name} · Current stock: ${formatQuantity(selectedMaterial.stock)} ${selectedMaterial.unit}`}
          onClose={() => setSelectedMaterial(null)}
          title="Receive material stock"
        >
          <form className="space-y-4" onSubmit={receiveStock}>
            <label className="block">
              <span className="form-label">Quantity received ({selectedMaterial.unit})</span>
              <input
                autoFocus
                className="form-field"
                min="0.01"
                onChange={(event) => setRestockAmount(event.target.value)}
                required
                step="0.01"
                type="number"
                value={restockAmount}
              />
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                onClick={() => setSelectedMaterial(null)}
                type="button"
              >
                Cancel
              </button>
              <PrimaryButton type="submit">Add stock</PrimaryButton>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default Materials;
