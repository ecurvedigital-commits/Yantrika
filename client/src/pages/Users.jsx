import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { KeyRound, Lock, Plus, Shield, Trash2, UserCheck, UserX } from "lucide-react";
import { ALL_TAB_KEYS, APP_TABS, DEFAULT_PERMISSIONS } from "../config/permissions.js";
import { useAuth } from "../context/AuthContext.jsx";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";

export default function Users() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [accessTarget, setAccessTarget] = useState(null);
  const [accessPerms, setAccessPerms] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", userId: "", password: "", role: "dealer" });

  const { data, isLoading, error } = useQuery({
    queryKey: ["users"],
    queryFn: () => api.users.list({ limit: 100 }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["users"] });

  const createMutation = useMutation({
    mutationFn: (payload) => api.users.create(payload),
    onSuccess: (res) => {
      toast.success(`Created ${res.user.userId} (${res.user.role})`);
      invalidate();
      setShowCreate(false);
      setForm({ name: "", email: "", userId: "", password: "", role: "dealer" });
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }) => api.users.update(id, body),
    onSuccess: () => {
      toast.success("Account updated");
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const resetMutation = useMutation({
    mutationFn: ({ id, password }) => api.users.resetPassword(id, password),
    onSuccess: () => {
      toast.success("Password reset and active sessions revoked");
      setResetTarget(null);
      setNewPassword("");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.users.remove(id),
    onSuccess: (res) => {
      toast.success(res?.message || "User removed");
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const openAccessModal = (u) => {
    setAccessTarget(u);
    setAccessPerms(Array.isArray(u.permissions) ? u.permissions : DEFAULT_PERMISSIONS[u.role] || []);
  };

  const togglePerm = (key) => {
    setAccessPerms((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const users = data?.items || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Access control"
        title="Team & roles"
        description="Manage admins, managers, and warehouse dealers. Changing roles revokes active sessions."
        action={
          <PrimaryButton onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            Add user
          </PrimaryButton>
        }
      />

      <Panel className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/70 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">User</th>
              <th className="px-4 py-3 font-semibold">User ID</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <BubbleIcon icon={Shield} tone={u.role === "admin" ? "indigo" : u.role === "manager" ? "sky" : "emerald"} size="sm" />
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono font-bold">{u.userId}</td>
                <td className="px-4 py-3">
                  <select
                    className="form-field max-w-[140px] py-1.5 text-xs font-semibold"
                    value={u.role}
                    aria-label={`Role for ${u.userId}`}
                    onChange={(e) => updateMutation.mutate({ id: u.id, body: { role: e.target.value } })}
                  >
                    <option value="admin">admin</option>
                    <option value="manager">manager</option>
                    <option value="cashier">cashier</option>
                    <option value="dealer">dealer</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      u.isActive ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-600"
                    }`}
                  >
                    {u.isActive ? "Active" : "Disabled"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    {u.role !== "admin" ? (
                      <SecondaryButton
                        className="min-h-[34px] px-3 py-1 text-xs"
                        onClick={() => openAccessModal(u)}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Access ({(u.permissions || []).length})
                      </SecondaryButton>
                    ) : (
                      <span className="inline-flex items-center rounded-xl bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        Full Access
                      </span>
                    )}
                    <SecondaryButton
                      className="min-h-[34px] px-3 py-1 text-xs"
                      onClick={() => setResetTarget(u)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Reset PW
                    </SecondaryButton>
                    {u.role !== "admin" ? (
                      <>
                        <SecondaryButton
                          className="min-h-[34px] px-3 py-1 text-xs"
                          onClick={() => updateMutation.mutate({ id: u.id, body: { isActive: !u.isActive } })}
                        >
                          {u.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                          {u.isActive ? "Disable" : "Enable"}
                        </SecondaryButton>
                        {u.id !== currentUser?.id ? (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            aria-label={`Delete ${u.userId}`}
                            title="Delete user"
                            className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <span className="inline-flex items-center rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        Protected
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {showCreate ? (
        <Modal title="Create user account" onClose={() => setShowCreate(false)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate(form);
            }}
          >
            <label className="block">
              <span className="form-label">Full name</span>
              <input className="form-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </label>
            <label className="block">
              <span className="form-label">Email</span>
              <input type="email" className="form-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="form-label">User ID</span>
                <input
                  className="form-field"
                  placeholder="DLR002"
                  value={form.userId}
                  onChange={(e) => setForm({ ...form, userId: e.target.value })}
                  required
                />
              </label>
              <label className="block">
                <span className="form-label">Role</span>
                <select className="form-field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="cashier">cashier</option>
                  <option value="dealer">dealer</option>
                  <option value="manager">manager</option>
                  <option value="admin">admin</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="form-label">Password (min 10 chars, upper + lower + number)</span>
              <input
                type="password"
                className="form-field"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </label>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setShowCreate(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={createMutation.isPending}>
                Create account
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {resetTarget ? (
        <Modal title={`Reset password for ${resetTarget.userId}`} onClose={() => setResetTarget(null)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              resetMutation.mutate({ id: resetTarget.id, password: newPassword });
            }}
          >
            <label className="block">
              <span className="form-label">New password</span>
              <input
                type="password"
                className="form-field"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </label>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setResetTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={resetMutation.isPending}>
                Reset password
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      ) : null}

      {accessTarget ? (
        <Modal
          title={`Tab Access · ${accessTarget.name}`}
          description={`User ID: ${accessTarget.userId} (${accessTarget.role}). Saving revokes active sessions so new access applies immediately.`}
          onClose={() => setAccessTarget(null)}
          size="max-w-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              {accessPerms.length} of {APP_TABS.length} permissions enabled
            </span>
            <div className="flex gap-2">
              <SecondaryButton className="min-h-[32px] px-3 py-1 text-xs" onClick={() => setAccessPerms(ALL_TAB_KEYS)}>
                Select all
              </SecondaryButton>
              <SecondaryButton className="min-h-[32px] px-3 py-1 text-xs" onClick={() => setAccessPerms([])}>
                Clear all
              </SecondaryButton>
            </div>
          </div>
          <div className="grid max-h-[45vh] gap-2 overflow-y-auto sm:grid-cols-2">
            {APP_TABS.map((t) => {
              const checked = accessPerms.includes(t.key);
              return (
                <label
                  key={t.key}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                    checked
                      ? "border-indigo-400 bg-indigo-50/70 font-semibold text-indigo-900 dark:border-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-200"
                      : "border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePerm(t.key)}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                  <span>{t.label}</span>
                </label>
              );
            })}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <SecondaryButton onClick={() => setAccessTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton
              disabled={updateMutation.isPending}
              onClick={() => {
                updateMutation.mutate(
                  { id: accessTarget.id, body: { permissions: accessPerms } },
                  { onSuccess: () => setAccessTarget(null) },
                );
              }}
            >
              {updateMutation.isPending ? "Saving..." : "Save Access"}
            </PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal
          title={`Delete ${deleteTarget.name}?`}
          description={`User ID: ${deleteTarget.userId} (${deleteTarget.role})`}
          onClose={() => setDeleteTarget(null)}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            All active sessions for this user will be revoked. If they have linked orders, deliveries, or stock adjustments, their account will be safely <strong>deactivated</strong> to preserve audit history.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <SecondaryButton onClick={() => setDeleteTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton
              className="from-rose-600 to-rose-500"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
            </PrimaryButton>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
