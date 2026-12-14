import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { KeyRound, Plus, Shield, UserCheck, UserX } from "lucide-react";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Modal } from "../components/Modal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";

export default function Users() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState("");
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
                  <div className="flex justify-end gap-2">
                    <SecondaryButton
                      className="min-h-[34px] px-3 py-1 text-xs"
                      onClick={() => setResetTarget(u)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Reset PW
                    </SecondaryButton>
                    <SecondaryButton
                      className="min-h-[34px] px-3 py-1 text-xs"
                      onClick={() => updateMutation.mutate({ id: u.id, body: { isActive: !u.isActive } })}
                    >
                      {u.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                      {u.isActive ? "Disable" : "Enable"}
                    </SecondaryButton>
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
    </div>
  );
}
