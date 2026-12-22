import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Eye, MapPin, Pencil, Plus, RotateCcw, Search, Trash2, UserCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { ShippingLabelModal } from "../components/ShippingLabelModal.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";

const BLANK_ADDR = { label: "Primary", line1: "", city: "", state: "", pincode: "", country: "India" };
const BLANK = { name: "", phone: "", email: "", gstin: "", notes: "", addresses: [{ ...BLANK_ADDR }] };

export default function Customers() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [archived, setArchived] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [labelCustomer, setLabelCustomer] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["customers", query, sort, page, archived],
    queryFn: () =>
      api.customers.list({
        q: query.trim(),
        sort,
        page,
        limit: 20,
        archived: archived ? "true" : undefined,
      }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    queryClient.invalidateQueries({ queryKey: ["customer-analytics"] });
  };

  const createMutation = useMutation({
    mutationFn: (payload) => api.customers.create(payload),
    onSuccess: (res) => {
      toast.success(`Added ${res.customer.name}`);
      if (res.duplicatePhone) toast("Warning: another customer already uses this phone number.", { icon: "⚠️" });
      invalidate();
      setShowAdd(false);
      setForm(BLANK);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => api.customers.update(id, payload),
    onSuccess: (res) => {
      toast.success(`Updated ${res.customer.name}`);
      if (res.duplicatePhone) toast("Warning: another customer already uses this phone number.", { icon: "⚠️" });
      invalidate();
      setEditTarget(null);
      setForm(BLANK);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.customers.remove(id),
    onSuccess: (res) => {
      toast.success(res?.message || "Customer removed");
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const restoreMutation = useMutation({
    mutationFn: (id) => api.customers.restore(id),
    onSuccess: (res) => {
      toast.success(`Restored ${res.customer.name}`);
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const customers = data?.items || [];
  const totalPages = data?.totalPages || 1;

  const openEdit = (c) => {
    setEditTarget(c);
    const existingAddresses =
      Array.isArray(c.addresses) && c.addresses.length > 0
        ? c.addresses.map((a) => ({
            label: a.label || "Primary",
            line1: a.line1 || a.address || "",
            city: a.city || "",
            state: a.state || "",
            pincode: a.pincode || "",
            country: a.country || "India",
          }))
        : c.address
          ? [{ label: "Primary", line1: c.address, city: "", state: "", pincode: "", country: "India" }]
          : [{ ...BLANK_ADDR }];
    setForm({
      name: c.name || "",
      phone: c.phone || "",
      email: c.email || "",
      gstin: c.gstin || "",
      notes: c.notes || "",
      addresses: existingAddresses,
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Customer Directory"
        title="Customers"
        description="Manage customers, view pending order quantities, create repeat orders, and download full PDF statements."
        action={
          <PrimaryButton
            onClick={() => {
              setForm(BLANK);
              setShowAdd(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add customer
          </PrimaryButton>
        }
      />

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 p-4 dark:border-slate-800">
          <label className="relative block w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, phone, email..."
              className="form-field pl-10"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="form-field w-auto text-xs"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort customers"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="-totalOrders">Sort: Most Orders</option>
              <option value="-totalValue">Sort: Highest Value</option>
              <option value="-pendingQty">Sort: Pending Qty</option>
              <option value="-lastOrderDate">Sort: Recent Order</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setArchived((a) => !a);
                setPage(1);
              }}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                archived
                  ? "border-amber-400 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {archived ? "Showing Archived" : "Show Archived"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 text-right font-semibold">Orders</th>
                <th className="px-4 py-3 text-right font-semibold">Total Value</th>
                <th className="px-4 py-3 text-right font-semibold">Pending Qty</th>
                <th className="px-4 py-3 font-semibold">Last Order</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <BubbleIcon icon={UserCheck} tone="sky" size="sm" />
                      <div>
                        <Link to={`/customers/${c.id}`} className="font-bold text-slate-900 hover:text-indigo-600 dark:text-white">
                          {c.name}
                        </Link>
                        {c.email ? <p className="text-xs text-slate-500">{c.email}</p> : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300">{c.phone || "—"}</td>
                  <td className="px-4 py-3 text-right font-bold">{c.totalOrders ?? 0}</td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-white">{formatInr(c.totalValue ?? 0)}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={`font-extrabold ${(c.pendingQty ?? 0) > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600"}`}>
                      {c.pendingQty ?? 0}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {c.lastOrderDate ? new Date(c.lastOrderDate).toLocaleDateString("en-IN") : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        to={`/customers/${c.id}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </Link>
                      <button
                        type="button"
                        onClick={() => setLabelCustomer(c)}
                        aria-label={`Shipping label for ${c.name}`}
                        title="Shipping & Delivery Label"
                        className="rounded-xl border border-slate-200 p-2 text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                      </button>
                      {archived ? (
                        <SecondaryButton
                          className="min-h-[32px] px-2.5 py-1 text-xs"
                          onClick={() => restoreMutation.mutate(c.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </SecondaryButton>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            aria-label={`Edit ${c.name}`}
                            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete ${c.name}`}
                            className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                    No customers found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200/70 px-4 py-3 text-xs dark:border-slate-800">
            <span className="text-slate-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <SecondaryButton disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="min-h-[32px] px-3 py-1 text-xs">
                Previous
              </SecondaryButton>
              <SecondaryButton disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="min-h-[32px] px-3 py-1 text-xs">
                Next
              </SecondaryButton>
            </div>
          </div>
        ) : null}
      </Panel>

      {showAdd || editTarget ? (
        <Modal
          title={editTarget ? `Edit ${editTarget.name}` : "Add Customer"}
          onClose={() => {
            setShowAdd(false);
            setEditTarget(null);
          }}
          size="max-w-2xl"
        >
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const cleanAddresses = (form.addresses || [])
                .map((a) => {
                  const line1 = (a.line1 || "").trim();
                  const city = (a.city || "").trim();
                  const state = (a.state || "").trim();
                  const pincode = (a.pincode || "").trim();
                  const country = (a.country || "India").trim();
                  const formatted = [line1, city, state && pincode ? `${state} - ${pincode}` : state || pincode, country]
                    .filter(Boolean)
                    .join(", ");
                  return {
                    label: (a.label || "Primary").trim(),
                    line1,
                    city,
                    state,
                    pincode,
                    country,
                    address: formatted,
                  };
                })
                .filter((a) => a.address);
              const payload = {
                name: form.name,
                phone: form.phone,
                email: form.email,
                gstin: form.gstin,
                notes: form.notes,
                addresses: cleanAddresses,
                address: cleanAddresses[0]?.address || "",
              };
              if (editTarget) {
                updateMutation.mutate({ id: editTarget.id, payload });
              } else {
                createMutation.mutate(payload);
              }
            }}
          >
            <label className="block sm:col-span-2">
              <span className="form-label">Customer Name *</span>
              <input className="form-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </label>
            <label className="block">
              <span className="form-label">Phone</span>
              <input className="form-field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 ..." />
            </label>
            <label className="block">
              <span className="form-label">Email</span>
              <input type="email" className="form-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="block">
              <span className="form-label">GSTIN / Tax ID (optional)</span>
              <input className="form-field" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
            </label>
            <label className="block">
              <span className="form-label">Notes</span>
              <input className="form-field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            <div className="space-y-3 sm:col-span-2">
              <div className="flex items-center justify-between">
                <span className="form-label mb-0">Delivery Addresses (Full Address, City, State, Pincode, Country)</span>
                <SecondaryButton
                  className="min-h-[30px] px-2.5 py-1 text-xs"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      addresses: [...(prev.addresses || []), { ...BLANK_ADDR, label: "Delivery" }],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add address
                </SecondaryButton>
              </div>
              {(form.addresses || []).map((addr, idx) => (
                <div key={idx} className="space-y-2 rounded-2xl border border-slate-200/80 p-3 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <input
                      className="form-field w-32 text-xs font-semibold"
                      placeholder="Label (Home/Shop)"
                      value={addr.label}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          addresses: prev.addresses.map((a, i) => (i === idx ? { ...a, label: e.target.value } : a)),
                        }))
                      }
                    />
                    <input
                      className="form-field flex-1 text-xs"
                      placeholder="House / Street / Area / Landmark"
                      value={addr.line1}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          addresses: prev.addresses.map((a, i) => (i === idx ? { ...a, line1: e.target.value } : a)),
                        }))
                      }
                    />
                    <button
                      type="button"
                      disabled={(form.addresses || []).length <= 1}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          addresses: prev.addresses.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove address"
                      className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-slate-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <input
                      className="form-field text-xs"
                      placeholder="City"
                      value={addr.city}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          addresses: prev.addresses.map((a, i) => (i === idx ? { ...a, city: e.target.value } : a)),
                        }))
                      }
                    />
                    <input
                      className="form-field text-xs"
                      placeholder="State"
                      value={addr.state}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          addresses: prev.addresses.map((a, i) => (i === idx ? { ...a, state: e.target.value } : a)),
                        }))
                      }
                    />
                    <input
                      className="form-field text-xs"
                      placeholder="Pincode"
                      value={addr.pincode}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          addresses: prev.addresses.map((a, i) => (i === idx ? { ...a, pincode: e.target.value } : a)),
                        }))
                      }
                    />
                    <input
                      className="form-field text-xs"
                      placeholder="Country"
                      value={addr.country}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          addresses: prev.addresses.map((a, i) => (i === idx ? { ...a, country: e.target.value } : a)),
                        }))
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <SecondaryButton
                onClick={() => {
                  setShowAdd(false);
                  setEditTarget(null);
                }}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {editTarget ? "Save Changes" : "Save Customer"}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal title={`Delete ${deleteTarget.name}?`} onClose={() => setDeleteTarget(null)}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            If this customer has existing orders, they will be safely <strong>archived</strong> instead of permanently deleted.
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

      {labelCustomer ? <ShippingLabelModal customer={labelCustomer} onClose={() => setLabelCustomer(null)} /> : null}
    </div>
  );
}
