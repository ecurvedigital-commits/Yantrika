import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, Boxes, History, ImagePlus, LayoutGrid, List, PackagePlus, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { cleanUnit } from "../utils/sound.js";
import { BarcodeLabelModal } from "../components/BarcodeLabelModal.jsx";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api, createIdempotencyKey } from "../services/api.js";

const BLANK = {
  name: "",
  category: "Metal",
  specification: "",
  unit: "pcs",
  costPrice: "0",
  sellingPrice: "0",
  stock: "0",
  minimumStock: "20",
  warehouse: "Main Godown A",
  barcode: "",
  note: "",
};

export default function Materials() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [view, setView] = useState("table");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [receiveQty, setReceiveQty] = useState("10");
  const [receiveNote, setReceiveNote] = useState("");
  const [qrTarget, setQrTarget] = useState(null);
  const [historyId, setHistoryId] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(BLANK);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["materials", query, archived],
    queryFn: () => api.materials.list({ q: query.trim(), archived: archived ? "true" : undefined, limit: 100 }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["materials"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["alerts"] });
  };

  const historyQuery = useQuery({
    queryKey: ["material-detail", historyId],
    queryFn: () => api.materials.get(historyId),
    enabled: Boolean(historyId),
  });

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.materials.create(payload);
      if (imageFile) await api.materials.uploadImage(res.material.id, imageFile);
      return res;
    },
    onSuccess: (res) => {
      const m = res.material;
      toast.success(`Saved ${m.name} (${m.barcode})`);
      invalidate();
      setShowAdd(false);
      setForm(BLANK);
      setImageFile(null);
      setImagePreview("");
      setQrTarget({
        itemType: "Material",
        id: m.id,
        code: m.code,
        barcode: m.barcode,
        name: m.name,
        spec: m.specification || m.warehouse,
        price: m.sellingPrice ?? 0,
      });
    },
    onError: (err) => toast.error(err.message),
  });

  const uploadMutation = useMutation({
    mutationFn: ({ id, file }) => api.materials.uploadImage(id, file),
    onSuccess: () => {
      toast.success("Material image updated");
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const receiveMutation = useMutation({
    mutationFn: (payload) => api.movements.create(payload),
    onSuccess: (res) => {
      toast.success(`Stock updated to ${res.material.stock} ${res.material.unit}`);
      invalidate();
      setReceiveTarget(null);
      setReceiveQty("10");
      setReceiveNote("");
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => api.materials.update(id, payload),
    onSuccess: (res) => {
      toast.success(`Updated ${res.material.name}`);
      invalidate();
      setEditTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.materials.remove(id),
    onSuccess: (res) => {
      toast.success(res?.message || "Material updated");
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const restoreMutation = useMutation({
    mutationFn: (id) => api.materials.restore(id),
    onSuccess: (res) => {
      toast.success(`Restored ${res.material.name}`);
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const openEdit = (m) => {
    setEditTarget(m);
    setEditForm({
      name: m.name || "",
      category: m.category || "Metal",
      specification: m.specification || "",
      unit: m.unit || "pcs",
      costPrice: String(m.costPrice ?? 0),
      sellingPrice: String(m.sellingPrice ?? 0),
      minimumStock: String(m.minimumStock ?? 0),
      warehouse: m.warehouse || "Main Godown A",
    });
  };

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const materials = data?.items || [];
  const lowCount = materials.filter((m) => m.stock <= m.minimumStock).length;
  const outCount = materials.filter((m) => m.stock === 0).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Raw stock"
        title="Materials inventory"
        description="Track raw plates, foils, bases, and finishes with atomic stock updates and QR labels."
        action={
          isStaff ? (
            <PrimaryButton onClick={() => setShowAdd(true)}>
              <Plus className="h-4 w-4" />
              Add material
            </PrimaryButton>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel className="flex items-center gap-4 p-4">
          <BubbleIcon icon={Boxes} tone="emerald" size="md" />
          <div>
            <p className="text-xs font-semibold text-slate-500">Material types</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{materials.length}</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-4 p-4">
          <BubbleIcon icon={PackagePlus} tone="amber" size="md" />
          <div>
            <p className="text-xs font-semibold text-slate-500">Below reorder level</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{lowCount}</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-4 p-4">
          <BubbleIcon icon={Boxes} tone="rose" size="md" />
          <div>
            <p className="text-xs font-semibold text-slate-500">Out of stock</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{outCount}</p>
          </div>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 p-4 dark:border-slate-800">
          <label className="relative block w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, code, warehouse..."
              className="form-field pl-10"
            />
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setArchived((a) => !a)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                archived
                  ? "border-amber-400 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {archived ? "Showing Archived" : "Show Archived"}
            </button>
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setView("table")}
              aria-label="Table view"
              className={`rounded-lg p-2 ${view === "table" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-label="Card view"
              className={`rounded-lg p-2 ${view === "grid" ? "bg-indigo-600 text-white" : "text-slate-500"}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            </div>
          </div>
        </div>

        {view === "table" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Material</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 text-right font-semibold">In stock</th>
                  <th className="px-4 py-3 text-right font-semibold">Reorder</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                {materials.map((m) => {
                  const low = m.stock <= m.minimumStock;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {m.image ? (
                            <img
                              src={api.imageUrl(m.image)}
                              alt={m.name}
                              className="h-10 w-10 rounded-xl object-cover"
                            />
                          ) : (
                            <BubbleIcon icon={Boxes} tone="slate" size="sm" />
                          )}
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-slate-900 dark:text-white">{m.name}</p>
                              <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                {m.barcode}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500">
                              {m.code} · {m.category} {m.specification ? `· ${m.specification}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300">{m.warehouse}</td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-extrabold ${
                            low ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"
                          }`}
                        >
                          {m.stock} {cleanUnit(m.unit)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-slate-500">
                        {m.minimumStock} {cleanUnit(m.unit)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {archived ? (
                            isStaff ? (
                              <SecondaryButton
                                className="min-h-[36px] px-3 py-1 text-xs"
                                onClick={() => restoreMutation.mutate(m.id)}
                                disabled={restoreMutation.isPending}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Restore
                              </SecondaryButton>
                            ) : null
                          ) : (
                            <>
                              {isStaff ? (
                                <>
                                  <label
                                    title="Upload photo"
                                    className="cursor-pointer rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    <ImagePlus className="h-4 w-4" />
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,image/avif"
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadMutation.mutate({ id: m.id, file });
                                      }}
                                    />
                                  </label>
                                  <SecondaryButton
                                    className="min-h-[36px] px-3 py-1 text-xs"
                                    onClick={() => setReceiveTarget(m)}
                                  >
                                    + Receive
                                  </SecondaryButton>
                                  <button
                                    type="button"
                                    onClick={() => openEdit(m)}
                                    aria-label={`Edit ${m.name}`}
                                    title="Edit material / reorder level"
                                    className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(m)}
                                    aria-label={`Delete ${m.name}`}
                                    title="Delete or archive material"
                                    className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              ) : null}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setHistoryId(m.id)}
                            aria-label={`Receipt history for ${m.name}`}
                            title="Receipt history"
                            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setQrTarget({
                                itemType: "Material",
                                id: m.id,
                                code: m.code,
                                barcode: m.barcode,
                                name: m.name,
                                spec: `${m.warehouse} · ${m.unit}`,
                                price: m.sellingPrice ?? 0,
                              })
                            }
                            aria-label={`Barcode label for ${m.name}`}
                            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Barcode className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {materials.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/70 bg-white/60 p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    {m.image ? (
                      <img src={api.imageUrl(m.image)} alt={m.name} className="h-14 w-14 rounded-2xl object-cover" />
                    ) : (
                      <BubbleIcon icon={Boxes} tone="emerald" size="lg" />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setQrTarget({
                          itemType: "Material",
                          id: m.id,
                          code: m.code,
                          barcode: m.barcode,
                          name: m.name,
                          spec: `${m.warehouse} · ${m.unit}`,
                          price: m.sellingPrice ?? 0,
                        })
                      }
                      aria-label={`Barcode label for ${m.name}`}
                      className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                    >
                      <Barcode className="h-4 w-4" />
                    </button>
                  </div>
                  <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">{m.name}</h3>
                  <p className="mt-1 inline-block rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {m.barcode}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {m.code} · {m.warehouse} · Reorder: {m.minimumStock} {cleanUnit(m.unit)}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-200/60 pt-3 dark:border-slate-800">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {m.stock} {cleanUnit(m.unit)}
                  </span>
                  {isStaff ? (
                    <SecondaryButton className="min-h-[34px] px-3 py-1 text-xs" onClick={() => setReceiveTarget(m)}>
                      + Receive
                    </SecondaryButton>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {showAdd ? (
        <Modal title="New Material" description="Generates a unique MAT-xxxxxx Code128 barcode (or scan an existing manufacturer barcode)." onClose={() => setShowAdd(false)} size="max-w-xl">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({
                name: form.name,
                category: form.category,
                specification: form.specification,
                unit: form.unit,
                costPrice: Number(form.costPrice) || 0,
                sellingPrice: Number(form.sellingPrice) || 0,
                stock: Number(form.stock) || 0,
                minimumStock: Number(form.minimumStock) || 0,
                warehouse: form.warehouse,
                note: form.note.trim(),
                ...(form.barcode.trim() ? { barcode: form.barcode.trim() } : {}),
              });
            }}
          >
            <label className="block">
              <span className="form-label">Material name</span>
              <input
                className="form-field"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </label>
            <label className="block">
              <span className="form-label">Category</span>
              <input
                className="form-field"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="form-label">Size / specification</span>
              <input
                className="form-field"
                value={form.specification}
                onChange={(e) => setForm({ ...form, specification: e.target.value })}
              />
            </label>
            <div className="block">
              <span className="form-label">Opening quantity &amp; unit</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label="Opening quantity"
                  className="form-field flex-1"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                />
                <select
                  aria-label="Unit"
                  className="form-field w-28"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                >
                  <option value="pcs">pcs</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="m">m</option>
                  <option value="cm">cm</option>
                  <option value="ml">ml</option>
                  <option value="litre">litre</option>
                  <option value="sheets">sheets</option>
                  <option value="box">box</option>
                  <option value="rolls">rolls</option>
                </select>
              </div>
              <span className="mt-1 block text-[11px] text-slate-400">
                Enter quantity on the left and pick measurement unit on the right.
              </span>
            </div>
            <label className="block">
              <span className="form-label">Cost price (INR)</span>
              <input
                type="number"
                min="0"
                step="any"
                className="form-field"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="form-label">Reorder level</span>
              <input
                type="number"
                min="0"
                step="any"
                className="form-field"
                value={form.minimumStock}
                onChange={(e) => setForm({ ...form, minimumStock: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="form-label">Warehouse</span>
              <input
                className="form-field"
                value={form.warehouse}
                onChange={(e) => setForm({ ...form, warehouse: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="form-label">Assign existing barcode (optional)</span>
              <input
                className="form-field"
                data-barcode-input="true"
                placeholder="Scan manufacturer barcode or leave blank"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="form-label">Note (optional)</span>
              <input
                className="form-field"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Supplier or initial batch note"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="form-label">Material Photo (optional, JPEG/PNG/WebP, max 5 MB)</span>
              <div className="flex items-center gap-3">
                {imagePreview ? (
                  <img src={imagePreview} alt="Preview" className="h-14 w-14 rounded-xl object-cover border border-slate-200" />
                ) : null}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setImageFile(file);
                    setImagePreview(file ? URL.createObjectURL(file) : "");
                  }}
                  className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-xl file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:font-semibold file:text-indigo-700"
                />
              </div>
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <SecondaryButton onClick={() => setShowAdd(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={createMutation.isPending}>
                <Barcode className="h-4 w-4" />
                {createMutation.isPending ? "Saving..." : "Generate Barcode & Save"}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {historyId ? (
        <Modal
          title={historyQuery.data?.material?.name || "Receipt History"}
          description={historyQuery.data?.material ? `${historyQuery.data.material.code} · Barcode: ${historyQuery.data.material.barcode}` : "Loading..."}
          onClose={() => setHistoryId(null)}
          size="max-w-xl"
        >
          {historyQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">Loading receipt history...</p>
          ) : historyQuery.data?.material?.recentMovements?.length ? (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {historyQuery.data.material.recentMovements.map((mv) => (
                <div key={mv.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {mv.type} · {mv.performedBy?.name || "System"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(mv.createdAt).toLocaleString("en-IN")} {mv.note ? `· ${mv.note}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-extrabold ${mv.quantity >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {mv.quantity >= 0 ? `+${mv.quantity}` : mv.quantity} {historyQuery.data.material.unit}
                    </p>
                    <p className="text-xs text-slate-500">Bal: {mv.balanceAfter}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-slate-500">No movements recorded yet.</p>
          )}
        </Modal>
      ) : null}

      {receiveTarget ? (
        <Modal
          title={`Receive ${receiveTarget.name}`}
          description={`Current balance: ${receiveTarget.stock} ${receiveTarget.unit}`}
          onClose={() => setReceiveTarget(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              receiveMutation.mutate({
                materialId: receiveTarget.id,
                type: "INBOUND",
                quantity: Number(receiveQty),
                note: receiveNote.trim() || "Stock received",
                idempotencyKey: createIdempotencyKey("mat"),
              });
            }}
          >
            <label className="block">
              <span className="form-label">Quantity received ({receiveTarget.unit})</span>
              <input
                type="number"
                min="0.0001"
                step="any"
                className="form-field"
                value={receiveQty}
                onChange={(e) => setReceiveQty(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="form-label">Note</span>
              <input
                type="text"
                className="form-field"
                value={receiveNote}
                onChange={(e) => setReceiveNote(e.target.value)}
                placeholder="Supplier / batch reference"
              />
            </label>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setReceiveTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={receiveMutation.isPending}>
                Confirm Inbound
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {qrTarget ? <BarcodeLabelModal {...qrTarget} onClose={() => setQrTarget(null)} onUpdated={invalidate} /> : null}

      {editTarget ? (
        <Modal
          title={`Edit ${editTarget.name}`}
          description={`Code: ${editTarget.code} · Barcode: ${editTarget.barcode}`}
          onClose={() => setEditTarget(null)}
          size="max-w-xl"
        >
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate({
                id: editTarget.id,
                payload: {
                  name: editForm.name,
                  category: editForm.category,
                  specification: editForm.specification,
                  unit: editForm.unit,
                  costPrice: Number(editForm.costPrice) || 0,
                  sellingPrice: Number(editForm.sellingPrice) || 0,
                  minimumStock: Number(editForm.minimumStock) || 0,
                  warehouse: editForm.warehouse,
                },
              });
            }}
          >
            <label className="block">
              <span className="form-label">Material name</span>
              <input className="form-field" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required />
            </label>
            <label className="block">
              <span className="form-label">Category</span>
              <input className="form-field" value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} />
            </label>
            <label className="block sm:col-span-2">
              <span className="form-label">Size / specification</span>
              <input className="form-field" value={editForm.specification} onChange={(e) => setEditForm({ ...editForm, specification: e.target.value })} />
            </label>
            <label className="block">
              <span className="form-label">Unit</span>
              <input className="form-field" value={editForm.unit} onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })} required />
              <span className="mt-1 block text-[11px] text-slate-400">Measurement unit only (pcs, kg, m, ml, box).</span>
            </label>
            <label className="block">
              <span className="form-label">Opening quantity (read-only)</span>
              <input
                type="number"
                className="form-field cursor-not-allowed bg-slate-100 text-slate-500 dark:bg-slate-800"
                value={editTarget.openingStock ?? 0}
                disabled
              />
              <span className="mt-1 block text-[11px] text-slate-400">
                Set at creation only. Stock changes via receipts, deliveries &amp; adjustments.
              </span>
            </label>
            <label className="block">
              <span className="form-label">Warehouse</span>
              <input className="form-field" value={editForm.warehouse} onChange={(e) => setEditForm({ ...editForm, warehouse: e.target.value })} />
            </label>
            <label className="block">
              <span className="form-label">Cost price (INR)</span>
              <input type="number" min="0" step="any" className="form-field" value={editForm.costPrice} onChange={(e) => setEditForm({ ...editForm, costPrice: e.target.value })} />
            </label>
            <label className="block">
              <span className="form-label">Reorder level (Alert threshold)</span>
              <input type="number" min="0" step="any" className="form-field" value={editForm.minimumStock} onChange={(e) => setEditForm({ ...editForm, minimumStock: e.target.value })} required />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <SecondaryButton onClick={() => setEditTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Saving..." : "Save changes"}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal
          title={`Delete ${deleteTarget.name}?`}
          description={`Code: ${deleteTarget.code} · Barcode: ${deleteTarget.barcode}`}
          onClose={() => setDeleteTarget(null)}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            If this material is used in any BOM, movement, receipt, or order, it will be safely <strong>archived</strong> instead of permanently deleted.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <SecondaryButton onClick={() => setDeleteTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton
              className="from-rose-600 to-rose-500"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Processing..." : "Confirm Delete"}
            </PrimaryButton>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
