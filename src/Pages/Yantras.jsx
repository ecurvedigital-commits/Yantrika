import { useState } from "react";
import Modal from "../components/Modal";
import PageHeader, {
  Panel,
  PrimaryButton,
  StatusBadge,
} from "../components/PageHeader";
import { useInventory } from "../context/useInventory";
import { formatQuantity, getNextId } from "../data/inventory";

const emptyYantra = {
  name: "",
  category: "Puja Yantra",
  dimensions: "",
  description: "",
  materials: [{ materialId: "", quantity: "" }],
};

function createMaterialRow(materials, isNew = false) {
  return {
    isNew: isNew || materials.length === 0,
    materialId: materials[0]?.id ?? "",
    name: "",
    specification: "",
    unit: "pcs",
    stock: "0",
    minimumStock: "0",
    quantity: "",
  };
}

function YantraForm({ materials, onClose, onSave, yantra }) {
  const [form, setForm] = useState(() =>
    yantra
      ? {
          ...yantra,
          materials: yantra.materials.map((material) => ({
            ...material,
            quantity: String(material.quantity),
          })),
        }
      : {
          ...emptyYantra,
          materials: [createMaterialRow(materials)],
        },
  );
  const [error, setError] = useState("");

  const updateMaterial = (index, key, value) => {
    setForm((current) => ({
      ...current,
      materials: current.materials.map((material, materialIndex) =>
        materialIndex === index
          ? { ...material, [key]: value }
          : material,
      ),
    }));
  };

  const addMaterialRow = () => {
    setForm((current) => ({
      ...current,
      materials: [...current.materials, createMaterialRow(materials, true)],
    }));
  };

  const removeMaterialRow = (index) => {
    setForm((current) => ({
      ...current,
      materials: current.materials.filter((_, rowIndex) => rowIndex !== index),
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");
    const newMaterials = [];
    const components = [];

    for (const component of form.materials) {
      const quantity = Number(component.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setError("Enter a quantity greater than zero for every BOM material.");
        return;
      }

      if (component.isNew) {
        const name = component.name.trim();
        const specification = component.specification.trim();
        const unit = component.unit.trim();
        const stock = Number(component.stock);
        const minimumStock = Number(component.minimumStock);

        if (!name || !specification || !unit) {
          setError("Enter a name, size/specification, and unit for each new material.");
          return;
        }
        if (
          !Number.isFinite(stock) ||
          stock < 0 ||
          !Number.isFinite(minimumStock) ||
          minimumStock < 0
        ) {
          setError("Opening stock and reorder level must be zero or more.");
          return;
        }

        const id = getNextId([...materials, ...newMaterials], "MAT");
        newMaterials.push({
          id,
          name,
          category: "Other",
          specification,
          unit,
          stock,
          minimumStock,
          warehouse: "Main Godown A",
        });
        components.push({ materialId: id, quantity });
      } else {
        if (!component.materialId) {
          setError("Choose a material or switch the row to manual entry.");
          return;
        }
        components.push({ materialId: component.materialId, quantity });
      }
    }

    if (!components.length) {
      setError("Add at least one material with a quantity per yantra.");
      return;
    }

    if (
      new Set(components.map((material) => material.materialId)).size !==
      components.length
    ) {
      setError("Each material can only be added once. Update its quantity instead.");
      return;
    }

    onSave({
      ...form,
      materials: components,
    }, newMaterials);
  };

  return (
    <Modal
      description="Define the yantra dimensions and the bill of materials required to build one unit."
      onClose={onClose}
      size="max-w-3xl"
      title={yantra ? "Edit yantra design" : "Add yantra design"}
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Yantra name
            </span>
            <input
              autoFocus
              className="form-field"
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              placeholder="e.g. Om Yantra"
              required
              value={form.name}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Category
            </span>
            <input
              className="form-field"
              onChange={(event) =>
                setForm({ ...form, category: event.target.value })
              }
              placeholder="e.g. Puja Yantra"
              required
              value={form.category}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Finished size / dimensions
            </span>
            <input
              className="form-field"
              onChange={(event) =>
                setForm({ ...form, dimensions: event.target.value })
              }
              placeholder="e.g. 6 × 6 in · 13 mm overall"
              required
              value={form.dimensions}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Description or production notes
            </span>
            <textarea
              className="form-field min-h-20 resize-y"
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
              placeholder="Optional notes about finish or assembly"
              value={form.description}
            />
          </label>
        </div>

        <div className="rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                Bill of materials
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Enter the amount of each material for one yantra.
              </p>
            </div>
            <button
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
              onClick={addMaterialRow}
              type="button"
            >
              + Add material manually
            </button>
          </div>
          <div className="space-y-3 p-4">
            {form.materials.map((component, index) => {
              const selectedMaterial = materials.find(
                (material) => material.id === component.materialId,
              );

              return (
                <div
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                  key={`component-${index}`}
                >
                  <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
                    <label className="min-w-0">
                      <span className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                        {component.isNew ? "New material name" : "Choose existing material"}
                      </span>
                      {component.isNew ? (
                        <input
                          autoComplete="off"
                          className="form-field"
                          onChange={(event) =>
                            updateMaterial(index, "name", event.target.value)
                          }
                          placeholder="Type material name"
                          required
                          value={component.name}
                        />
                      ) : (
                        <select
                          className="form-field"
                          onChange={(event) =>
                            updateMaterial(index, "materialId", event.target.value)
                          }
                          required
                          value={component.materialId}
                        >
                          <option disabled value="">
                            Choose material
                          </option>
                          {materials.map((material) => (
                            <option key={material.id} value={material.id}>
                              {material.id} · {material.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {selectedMaterial && !component.isNew && (
                        <span className="mt-1 block truncate text-[10px] text-slate-400">
                          Size: {selectedMaterial.specification}
                        </span>
                      )}
                    </label>
                    <label>
                      <span className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                        Qty / yantra
                      </span>
                      <span className="flex items-center gap-1">
                        <input
                          className="form-field min-w-0"
                          min="0.01"
                          onChange={(event) =>
                            updateMaterial(index, "quantity", event.target.value)
                          }
                          required
                          step="0.01"
                          type="number"
                          value={component.quantity}
                        />
                        <span className="w-10 shrink-0 text-[10px] text-slate-500">
                          {component.isNew
                            ? component.unit
                            : selectedMaterial?.unit ?? ""}
                        </span>
                      </span>
                    </label>
                    <div className="flex items-center justify-end gap-1">
                      {materials.length > 0 && (
                        <button
                          className="rounded-lg px-2.5 py-2 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"
                          onClick={() => {
                            updateMaterial(index, "isNew", !component.isNew);
                            updateMaterial(
                              index,
                              "materialId",
                              component.isNew ? materials[0].id : "",
                            );
                          }}
                          type="button"
                        >
                          {component.isNew ? "Use stock item" : "Type new"}
                        </button>
                      )}
                      <button
                        aria-label="Remove material"
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        disabled={form.materials.length === 1}
                        onClick={() => removeMaterialRow(index)}
                        type="button"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  {component.isNew && (
                    <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="sm:col-span-2">
                        <span className="form-label">Size / specification</span>
                        <input
                          className="form-field"
                          onChange={(event) =>
                            updateMaterial(index, "specification", event.target.value)
                          }
                          placeholder="e.g. 4 × 4 in · 0.8 mm"
                          required
                          value={component.specification}
                        />
                      </label>
                      <label>
                        <span className="form-label">Stock unit</span>
                        <input
                          className="form-field"
                          onChange={(event) =>
                            updateMaterial(index, "unit", event.target.value)
                          }
                          placeholder="pcs, kg, L..."
                          required
                          value={component.unit}
                        />
                      </label>
                      <label>
                        <span className="form-label">Opening stock</span>
                        <input
                          className="form-field"
                          min="0"
                          onChange={(event) =>
                            updateMaterial(index, "stock", event.target.value)
                          }
                          required
                          step="0.01"
                          type="number"
                          value={component.stock}
                        />
                      </label>
                      <label>
                        <span className="form-label">Reorder level</span>
                        <input
                          className="form-field"
                          min="0"
                          onChange={(event) =>
                            updateMaterial(index, "minimumStock", event.target.value)
                          }
                          required
                          step="0.01"
                          type="number"
                          value={component.minimumStock}
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <button
            className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            type="submit"
          >
            {yantra ? "Save changes" : "Save yantra & BOM"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Yantras() {
  const { inventory, setInventory } = useInventory();
  const [showForm, setShowForm] = useState(false);
  const [selectedYantra, setSelectedYantra] = useState(null);
  const [editingYantra, setEditingYantra] = useState(null);

  const saveYantra = (form, newMaterials) => {
    const savedYantra = {
      ...form,
      id: editingYantra?.id ?? getNextId(inventory.yantras, "YTR"),
    };
    setInventory((current) => ({
      ...current,
      materials: [...newMaterials, ...current.materials],
      yantras: editingYantra
        ? current.yantras.map((item) =>
            item.id === editingYantra.id ? savedYantra : item,
          )
        : [savedYantra, ...current.yantras],
    }));
    setShowForm(false);
    setEditingYantra(null);
  };

  const openAddForm = () => {
    setEditingYantra(null);
    setShowForm(true);
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader
        action={
          <PrimaryButton onClick={openAddForm}>+ Add yantra</PrimaryButton>
        }
        description="Each yantra design has its own size, material list, and per-unit quantities. Order planning uses this recipe."
        eyebrow="Product recipes"
        title="Yantras & bill of materials"
      />
      <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs leading-5 text-amber-900">
        The Om Yantra recipe is example data to demonstrate material planning. Update its measurements and quantities to match your actual production process.
      </p>

      {inventory.yantras.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {inventory.yantras.map((yantra) => (
            <Panel className="p-5" key={yantra.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-lg font-bold text-indigo-700">
                    ॐ
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{yantra.name}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {yantra.id} · {yantra.category}
                    </p>
                  </div>
                </div>
                <StatusBadge tone="info">{yantra.materials.length} parts</StatusBadge>
              </div>
              <div className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Finished dimensions
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {yantra.dimensions}
                </p>
              </div>
              <p className="mt-4 line-clamp-2 min-h-10 text-xs leading-5 text-slate-500">
                {yantra.description || "No production notes added."}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  className="min-h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-indigo-700 transition hover:border-indigo-200 hover:bg-indigo-50"
                  onClick={() => setSelectedYantra(yantra)}
                  type="button"
                >
                  View BOM
                </button>
                <button
                  className="min-h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                  onClick={() => {
                    setEditingYantra(yantra);
                    setShowForm(true);
                  }}
                  type="button"
                >
                  Edit design
                </button>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel className="p-10 text-center">
          <p className="font-semibold text-slate-800">No yantra recipes yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Add a design and specify its materials to start planning orders.
          </p>
        </Panel>
      )}

      {showForm && (
        <YantraForm
          materials={inventory.materials}
          onClose={() => {
            setShowForm(false);
            setEditingYantra(null);
          }}
          onSave={saveYantra}
          yantra={editingYantra}
        />
      )}

      {selectedYantra && (
        <Modal
          description={`${selectedYantra.id} · ${selectedYantra.dimensions}`}
          onClose={() => setSelectedYantra(null)}
          title={selectedYantra.name}
        >
          <div className="mb-4 rounded-xl bg-indigo-50/70 p-3.5 text-xs leading-5 text-indigo-900">
            {selectedYantra.description || "No additional production notes."}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Material ID & name</th>
                  <th className="px-4 py-3">Size / specification</th>
                  <th className="px-4 py-3 text-right">Qty / unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedYantra.materials.map((component) => {
                  const material = inventory.materials.find(
                    (item) => item.id === component.materialId,
                  );

                  return (
                    <tr key={component.materialId}>
                      <td className="px-4 py-3">
                        <span className="block font-semibold text-slate-800">
                          {material?.name ?? "Material removed"}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {component.materialId}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {material?.specification ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">
                        {formatQuantity(component.quantity)} {material?.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            className="mt-5 min-h-11 w-full rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 sm:w-auto"
            onClick={() => setSelectedYantra(null)}
            type="button"
          >
            Done
          </button>
        </Modal>
      )}
    </div>
  );
}

export default Yantras;
