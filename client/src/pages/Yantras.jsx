import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, ImagePlus, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { BarcodeLabelModal } from "../components/BarcodeLabelModal.jsx";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";

export default function Yantras() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [qrTarget, setQrTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [archived, setArchived] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [form, setForm] = useState({
    name: "",
    category: "Puja Yantra",
    size: "",
    description: "",
    costPrice: "0",
    sellingPrice: "0",
    taxPercent: "12",
    materials: [],
  });

  const yantrasQuery = useQuery({
    queryKey: ["yantras", archived],
    queryFn: () => api.yantras.list({ archived: archived ? "true" : undefined, limit: 100 }),
  });

  const materialsQuery = useQuery({
    queryKey: ["materials", "all"],
    queryFn: () => api.materials.list({ limit: 100 }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["yantras"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const saveMutation = useMutation({
    mutationFn: async (payload) => {
      const res = editing ? await api.yantras.update(editing.id, payload) : await api.yantras.create(payload);
      if (imageFile) await api.yantras.uploadImage(res.yantra.id, imageFile);
      return res;
    },
    onSuccess: (res) => {
      toast.success(`Saved ${res.yantra.name}`);
      invalidate();
      setShowForm(false);
      setEditing(null);
      setImageFile(null);
      setImagePreview("");
    },
    onError: (err) => toast.error(err.message),
  });

  const uploadMutation = useMutation({
    mutationFn: ({ id, file }) => api.yantras.uploadImage(id, file),
    onSuccess: () => {
      toast.success("Yantra image updated");
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.yantras.remove(id),
    onSuccess: (res) => {
      toast.success(res?.message || "Yantra updated");
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const restoreMutation = useMutation({
    mutationFn: (id) => api.yantras.restore(id),
    onSuccess: (res) => {
      toast.success(`Restored ${res.yantra.name}`);
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  if (yantrasQuery.isLoading || materialsQuery.isLoading) return <PageSkeleton />;

  const yantras = yantrasQuery.data?.items || [];
  const materials = materialsQuery.data?.items || [];

  const openNew = () => {
    setEditing(null);
    setImageFile(null);
    setImagePreview("");
    setForm({
      name: "",
      category: "Puja Yantra",
      size: "",
      description: "",
      costPrice: "0",
      sellingPrice: "0",
      taxPercent: "12",
      materials: materials[0] ? [{ materialId: materials[0].id, quantity: 1 }] : [],
    });
    setShowForm(true);
  };

  const openEdit = (y) => {
    setEditing(y);
    setImageFile(null);
    setImagePreview(y.image ? api.imageUrl(y.image) : "");
    setForm({
      name: y.name,
      category: y.category || "Puja Yantra",
      size: y.size || "",
      description: y.description || "",
      costPrice: String(y.costPrice ?? 0),
      sellingPrice: String(y.sellingPrice ?? 0),
      taxPercent: String(y.taxPercent ?? 12),
      materials: y.materials.map((m) => ({ materialId: m.materialId, quantity: m.quantity })),
    });
    setShowForm(true);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Product recipes"
        title="Yantras & bill of materials"
        description="Each yantra design defines its exact per-unit material BOM used by order planning and production."
        action={
          <div className="flex flex-wrap items-center gap-2">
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
            {isStaff ? (
              <PrimaryButton onClick={openNew}>
                <Plus className="h-4 w-4" />
                Add yantra
              </PrimaryButton>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {yantras.map((y) => (
          <Panel key={y.id} className="flex flex-col justify-between overflow-hidden">
            <div>
              {y.image ? (
                <img src={api.imageUrl(y.image)} alt={y.name} className="h-44 w-full object-cover" />
              ) : (
                <div className="flex h-36 items-center justify-center bg-gradient-to-br from-indigo-500/15 to-sky-500/15">
                  <BubbleIcon icon={Sparkles} tone="indigo" size="lg" />
                </div>
              )}
              <div className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {y.code} · {y.category}
                    </span>
                    <h2 className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">{y.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setQrTarget({
                        itemType: "Yantra",
                        id: y.id,
                        code: y.code,
                        barcode: y.barcode,
                        name: y.name,
                        spec: y.size || "Puja Yantra",
                        price: y.sellingPrice ?? 0,
                      })
                    }
                    aria-label={`Barcode label for ${y.name}`}
                    className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                  >
                    <Barcode className="h-4 w-4" />
                  </button>
                </div>
                {y.size ? <p className="mt-1 text-xs font-semibold text-slate-500">Size: {y.size}</p> : null}
                {y.description ? (
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{y.description}</p>
                ) : null}
                <p className="mt-3 text-xs font-bold text-slate-500">
                  {y.materials.length} BOM components · Finished stock: <span className="text-emerald-600 dark:text-emerald-400">{y.stock ?? 0} pcs</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 px-5 py-3 dark:border-slate-800">
              <SecondaryButton className="min-h-[36px] px-3 py-1 text-xs" onClick={() => setDetail(y)}>
                View BOM
              </SecondaryButton>
              {isStaff ? (
                archived ? (
                  <SecondaryButton
                    className="min-h-[36px] px-3 py-1 text-xs"
                    onClick={() => restoreMutation.mutate(y.id)}
                    disabled={restoreMutation.isPending}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </SecondaryButton>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <label
                      title="Upload image"
                      className="cursor-pointer rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) uploadMutation.mutate({ id: y.id, file });
                        }}
                      />
                    </label>
                    <SecondaryButton className="min-h-[36px] px-3 py-1 text-xs" onClick={() => openEdit(y)}>
                      Edit
                    </SecondaryButton>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(y)}
                      aria-label={`Delete ${y.name}`}
                      title="Delete or archive yantra"
                      className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )
              ) : null}
            </div>
          </Panel>
        ))}
      </div>

      {detail ? (
        <Modal title={detail.name} description={`${detail.code} · ${detail.size || "Standard"}`} onClose={() => setDetail(null)}>
          <div className="space-y-3">
            {detail.materials.map((item) => (
              <div
                key={item.materialId}
                className="flex items-center justify-between rounded-xl border border-slate-200/70 p-3 dark:border-slate-800"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.code} · In stock: {item.stock} {item.unit}
                  </p>
                </div>
                <span className="rounded-xl bg-indigo-500/10 px-3 py-1 text-xs font-extrabold text-indigo-600 dark:text-indigo-300">
                  {item.quantity} {item.unit} / unit
                </span>
              </div>
            ))}
          </div>
        </Modal>
      ) : null}

      {showForm ? (
        <Modal
          title={editing ? "Edit yantra design" : "Add yantra design"}
          description="Specify dimensions and per-unit BOM quantities."
          onClose={() => setShowForm(false)}
          size="max-w-2xl"
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate({
                name: form.name,
                category: form.category,
                size: form.size,
                description: form.description,
                costPrice: Number(form.costPrice) || 0,
                sellingPrice: Number(form.sellingPrice) || 0,
                taxPercent: Number(form.taxPercent) || 0,
                materials: form.materials.map((m) => ({ materialId: m.materialId, quantity: Number(m.quantity) })),
              });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="form-label">Yantra name</span>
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
                <span className="form-label">Size / dimensions</span>
                <input
                  className="form-field"
                  value={form.size}
                  onChange={(e) => setForm({ ...form, size: e.target.value })}
                />
              </label>
              <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
                <label className="block">
                  <span className="form-label">Cost Price (INR)</span>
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
                  <span className="form-label">Selling Price (INR)</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="form-field"
                    value={form.sellingPrice}
                    onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="form-label">GST %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    className="form-field"
                    value={form.taxPercent}
                    onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
                  />
                </label>
              </div>
              <label className="block sm:col-span-2">
                <span className="form-label">Description</span>
                <textarea
                  rows={2}
                  className="form-field"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="form-label">Product Photo (optional, JPEG/PNG/WebP, max 5 MB)</span>
                <div className="flex items-center gap-3">
                  {imagePreview ? (
                    <img src={imagePreview} alt="Yantra preview" className="h-14 w-14 rounded-xl object-cover border border-slate-200" />
                  ) : null}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setImageFile(file);
                      setImagePreview(file ? URL.createObjectURL(file) : editing?.image ? api.imageUrl(editing.image) : "");
                    }}
                    className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-xl file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:font-semibold file:text-indigo-700"
                  />
                </div>
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="form-label mb-0">Bill of materials (optional)</span>
                  <p className="text-[11px] text-slate-500">Leave empty for ready-made / bought-out items not manufactured in-house.</p>
                </div>
                <SecondaryButton
                  className="min-h-[32px] shrink-0 px-3 py-1 text-xs"
                  onClick={() =>
                    setForm({
                      ...form,
                      materials: [...form.materials, { materialId: materials[0]?.id || "", quantity: 1 }],
                    })
                  }
                >
                  + Add row
                </SecondaryButton>
              </div>
              {form.materials.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-3.5 py-2.5 text-xs text-slate-500 dark:border-slate-700">
                  No raw materials attached (direct bought-out / ready-made item). Click &ldquo;+ Add row&rdquo; if manufactured from raw materials.
                </div>
              ) : null}
              {form.materials.map((row, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_7rem_auto] items-center gap-2">
                  <select
                    className="form-field"
                    value={row.materialId}
                    onChange={(e) => {
                      const next = [...form.materials];
                      next[idx] = { ...next[idx], materialId: e.target.value };
                      setForm({ ...form, materials: next });
                    }}
                  >
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.0001"
                    step="any"
                    className="form-field"
                    value={row.quantity}
                    onChange={(e) => {
                      const next = [...form.materials];
                      next[idx] = { ...next[idx], quantity: e.target.value };
                      setForm({ ...form, materials: next });
                    }}
                    required
                  />
                  <button
                    type="button"
                    aria-label="Remove BOM row"
                    onClick={() =>
                      setForm({ ...form, materials: form.materials.filter((_, i) => i !== idx) })
                    }
                    className="rounded-xl p-2.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <SecondaryButton onClick={() => setShowForm(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? "Saving..." : "Save yantra"}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {qrTarget ? <BarcodeLabelModal {...qrTarget} onClose={() => setQrTarget(null)} onUpdated={invalidate} /> : null}

      {deleteTarget ? (
        <Modal
          title={`Delete ${deleteTarget.name}?`}
          description={`Code: ${deleteTarget.code} · Barcode: ${deleteTarget.barcode}`}
          onClose={() => setDeleteTarget(null)}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            If this yantra is used in any completed orders, sales, or stock movements, it will be safely <strong>archived</strong> instead of permanently deleted.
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
