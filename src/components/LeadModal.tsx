"use client";

import { useState } from "react";
import { useDeleteLead, useMessages, useSaveLead } from "@/lib/queries";
import { STAGES, stageMeta } from "@/lib/stages";
import type { LeadDTO } from "@/lib/types";
import { useApp } from "./AppContext";
import { ErrorNote, Modal } from "./ui";

type Form = Record<string, string>;

const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};

export type LeadPrefill = Partial<Record<"name" | "company" | "industry" | "region" | "status" | "openingMessage", string>>;

export default function LeadModal({
  lead,
  initial,
  onClose,
  onSaved,
  onDeleted,
}: {
  lead: LeadDTO | null; // null = new lead
  initial?: LeadPrefill; // prefill for a new lead
  onClose: () => void;
  onSaved: (l: LeadDTO) => void;
  onDeleted?: (id: string) => void;
}) {
  const { me, isAdmin, settings, activeUsers } = useApp();
  const canEdit = !lead || isAdmin || lead.owner.id === me.id;
  const templates = useMessages().data ?? []; // usually already cached from the Messages page or a prefetch
  const saveLead = useSaveLead();
  const deleteLead = useDeleteLead();
  const [f, setF] = useState<Form>({
    name: lead?.name ?? initial?.name ?? "",
    company: lead?.company ?? initial?.company ?? "",
    title: lead?.title ?? "",
    industry: lead?.industry ?? initial?.industry ?? settings.industries[0] ?? "",
    region: lead?.region ?? initial?.region ?? "",
    linkedinUrl: lead?.linkedinUrl ?? "",
    email: lead?.email ?? "",
    phone: lead?.phone ?? "",
    openingMessage: lead?.openingMessage?.id ?? initial?.openingMessage ?? "",
    dealValue: lead?.dealValue != null ? String(lead.dealValue) : "",
    nextStep: lead?.nextStep ?? "",
    notes: lead?.notes ?? "",
    lostReason: lead?.lostReason ?? "",
    meetingAt: toLocalInput(lead?.meetingAt),
    status: lead?.status ?? initial?.status ?? "new",
    owner: lead?.owner.id ?? me.id,
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const busy = saveLead.isPending || deleteLead.isPending || saveLead.isSuccess || deleteLead.isSuccess;
  const error = (saveLead.error ?? deleteLead.error)?.message ?? null;

  function save(e: React.FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = { ...f, meetingAt: f.meetingAt ? new Date(f.meetingAt).toISOString() : "" };
    if (!isAdmin) delete body.owner;
    saveLead.mutate({ id: lead?.id, body }, { onSuccess: onSaved }); // the leads cache is updated inside the mutation
  }

  function remove() {
    if (!lead || !confirm(`Delete ${lead.name}? This can't be undone.`)) return;
    deleteLead.mutate(lead.id, { onSuccess: (id) => onDeleted?.(id) });
  }

  const industries = Array.from(new Set([...settings.industries, ...(f.industry ? [f.industry] : [])]));

  return (
    <Modal title={lead ? lead.name : "Add lead"} onClose={onClose} wide>
      {lead?.stale && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          Status hasn&apos;t changed for {lead.daysInStatus} days. Move it forward or mark it lost.
        </div>
      )}
      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={!canEdit || busy} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Name *</label>
            <input className="input" value={f.name} onChange={set("name")} required autoFocus={!lead} />
          </div>
          <div>
            <label className="label">Company</label>
            <input className="input" value={f.company} onChange={set("company")} />
          </div>
          <div>
            <label className="label">Job title</label>
            <input className="input" value={f.title} onChange={set("title")} placeholder="Founder, MD…" />
          </div>
          <div>
            <label className="label">Industry</label>
            <select className="input" value={f.industry} onChange={set("industry")}>
              <option value="">Not set</option>
              {industries.map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={f.status} onChange={set("status")}>
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Owner</label>
            <select className="input" value={f.owner} onChange={set("owner")} disabled={!isAdmin}>
              {activeUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
              {lead && !activeUsers.some((u) => u.id === lead.owner.id) && <option value={lead.owner.id}>{lead.owner.name}</option>}
            </select>
          </div>
          <div>
            <label className="label">LinkedIn URL</label>
            <input className="input" value={f.linkedinUrl} onChange={set("linkedinUrl")} placeholder="https://linkedin.com/in/…" />
          </div>
          <div>
            <label className="label">Region</label>
            <input className="input" value={f.region} onChange={set("region")} placeholder="Dubai, UK…" />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" value={f.email} onChange={set("email")} />
          </div>
          <div>
            <label className="label">Phone / WhatsApp</label>
            <input className="input" value={f.phone} onChange={set("phone")} />
          </div>
          <div>
            <label className="label">Opening message used</label>
            <select className="input" value={f.openingMessage} onChange={set("openingMessage")}>
              <option value="">Not recorded</option>
              {templates
                .filter((t) => !t.archived || t.id === f.openingMessage)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.version} · {t.title}
                    {t.archived ? " (archived)" : ""}
                  </option>
                ))}
            </select>
            {lead?.messageVersion && !lead.openingMessage && <p className="mt-1 text-xs text-ink-soft">Previously noted as &quot;{lead.messageVersion}&quot;</p>}
          </div>
          <div>
            <label className="label">Deal value</label>
            <input className="input" type="number" min={0} value={f.dealValue} onChange={set("dealValue")} placeholder="0" />
          </div>
          <div>
            <label className="label">Meeting date & time</label>
            <input className="input" type="datetime-local" value={f.meetingAt} onChange={set("meetingAt")} />
          </div>
          <div>
            <label className="label">Next step</label>
            <input className="input" value={f.nextStep} onChange={set("nextStep")} placeholder="Send follow-up on Friday" />
          </div>
          {f.status === "lost" && (
            <div className="sm:col-span-2">
              <label className="label">Why lost?</label>
              <input className="input" value={f.lostReason} onChange={set("lostReason")} placeholder="No budget, not a fit…" />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="label">Notes</label>
            <textarea className="input min-h-24" value={f.notes} onChange={set("notes")} placeholder="What they said, objections, context…" />
          </div>
        </fieldset>

        <ErrorNote message={error} />
        {!canEdit && <p className="text-sm text-ink-soft">Only {lead?.owner.name} or an admin can edit this lead.</p>}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>{lead && canEdit && <button type="button" onClick={remove} className="btn-danger" disabled={busy}>Delete</button>}</div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
            {canEdit && <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : lead ? "Save changes" : "Add lead"}</button>}
          </div>
        </div>
      </form>

      {lead && lead.history.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <h3 className="mb-3 text-sm font-semibold">Status history</h3>
          <ol className="space-y-2">
            {[...lead.history].reverse().map((h, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: stageMeta(h.to).color }} />
                <span>
                  {h.from ? <>{stageMeta(h.from).label} → </> : "Added as "}
                  <b>{stageMeta(h.to).label}</b>
                </span>
                <span className="ml-auto text-xs text-ink-soft">
                  {h.by} · {new Date(h.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Modal>
  );
}
