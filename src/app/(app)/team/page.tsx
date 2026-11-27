"use client";

import { useState } from "react";
import { useApp } from "@/components/AppContext";
import { Badge, ErrorNote, Modal, PageHeader } from "@/components/ui";
import { api, initials } from "@/lib/api";
import type { UserDTO } from "@/lib/types";

export default function TeamPage() {
  const { me, isAdmin, users, refreshUsers } = useApp();
  const [adding, setAdding] = useState(false);
  const [pwFor, setPwFor] = useState<UserDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function update(u: UserDTO, body: Record<string, unknown>) {
    setError(null);
    try {
      await api(`/api/users/${u.id}`, { method: "PATCH", body });
      await refreshUsers();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="max-w-4xl">
      <PageHeader title="Team" subtitle="Everyone who logs outreach and owns leads.">
        {isAdmin && <button className="btn-primary" onClick={() => setAdding(true)}>+ Add team member</button>}
      </PageHeader>
      <ErrorNote message={error} />

      <div className="card mt-3 divide-y divide-line">
        {users.map((u) => (
          <div key={u.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${u.active ? "" : "opacity-60"}`}>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">{initials(u.name)}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-medium">
                {u.name}
                {u.id === me.id && <Badge>You</Badge>}
                {u.role === "admin" && <Badge tone="brand">Admin</Badge>}
                {!u.active && <Badge tone="red">Deactivated</Badge>}
              </div>
              <div className="truncate text-xs text-ink-soft">{u.email}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(isAdmin || u.id === me.id) && (
                <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setPwFor(u)}>
                  {u.id === me.id ? "Change password" : "Reset password"}
                </button>
              )}
              {isAdmin && u.id !== me.id && (
                <>
                  <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => update(u, { role: u.role === "admin" ? "member" : "admin" })}>
                    {u.role === "admin" ? "Make member" : "Make admin"}
                  </button>
                  <button className={`${u.active ? "btn-danger" : "btn-ghost"} px-2.5 py-1.5 text-xs`} onClick={() => update(u, { active: !u.active })}>
                    {u.active ? "Deactivate" : "Reactivate"}
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-soft">
        Deactivated members can&apos;t sign in and aren&apos;t flagged for missed days. Their leads and past numbers stay in the stats.
        {isAdmin ? " Members can edit their own leads and logs; admins can edit everything." : ""}
      </p>

      {adding && <AddMember onClose={() => setAdding(false)} onDone={async () => { await refreshUsers(); setAdding(false); }} />}
      {pwFor && <PasswordModal user={pwFor} self={pwFor.id === me.id} onClose={() => setPwFor(null)} />}
    </div>
  );
}

function AddMember({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: "", email: "", password: "", role: "member" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/users", { method: "POST", body: f });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal title="Add team member" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div><label className="label">Name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus /></div>
        <div><label className="label">Email (used to sign in)</label><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
        <div>
          <label className="label">Temporary password</label>
          <input className="input" type="text" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} autoComplete="new-password" />
          <p className="mt-1 text-xs text-ink-soft">At least 8 characters. Share it privately; they can change it under Team.</p>
        </div>
        <div>
          <label className="label">Role</label>
          <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="member">Member: own leads and logs</option>
            <option value="admin">Admin: everything, incl. team and settings</option>
          </select>
        </div>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? "Adding…" : "Add member"}</button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordModal({ user, self, onClose }: { user: UserDTO; self: boolean; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api(`/api/users/${user.id}`, { method: "PATCH", body: { password: pw } });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Modal title={self ? "Change your password" : `Reset password for ${user.name}`} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <p className="text-sm">Password updated.</p>
          <div className="flex justify-end"><button className="btn-primary" onClick={onClose}>Done</button></div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div><label className="label">New password</label><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} required autoFocus autoComplete="new-password" /></div>
          <ErrorNote message={error} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn-primary">Save</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
