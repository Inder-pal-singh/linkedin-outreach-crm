"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApp } from "@/components/AppContext";
import LeadModal, { LeadPrefill } from "@/components/LeadModal";
import { Badge, ErrorNote, Modal, PageHeader, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { qk, useMessages } from "@/lib/queries";
import { extractVariables, fillTemplate, leadHintsFromValues, tokenize } from "@/lib/templates";
import type { OpeningMessageDTO } from "@/lib/types";

/** Message text with {{variables}} highlighted (or replaced by filled values). */
function Highlighted({ body, values }: { body: string; values?: Record<string, string> }) {
  const lower = new Map(Object.entries(values ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap">
      {tokenize(body).map((t, i) => {
        if (!t.variable) return <span key={i}>{t.text}</span>;
        const v = lower.get(t.variable.toLowerCase())?.trim();
        return v ? (
          <mark key={i} className="rounded bg-green-50 px-0.5 text-green-800">{v}</mark>
        ) : (
          <mark key={i} className="rounded bg-brand-50 px-0.5 font-medium text-brand">{t.text}</mark>
        );
      })}
    </p>
  );
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

export default function MessagesPage() {
  const { isAdmin, settings } = useApp();
  const qc = useQueryClient();
  const { data: msgs, error: loadError } = useMessages();
  const [actionError, setError] = useState<string | null>(null);
  const error = actionError ?? loadError?.message ?? null;
  const [industry, setIndustry] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [using, setUsing] = useState<OpeningMessageDTO | null>(null);
  const [editing, setEditing] = useState<OpeningMessageDTO | "new" | null>(null);
  const [addLead, setAddLead] = useState<LeadPrefill | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // After a template write: refresh templates, plus leads and stats, which show version codes and titles.
  const load = () => {
    qc.invalidateQueries({ queryKey: qk.messages });
    qc.invalidateQueries({ queryKey: qk.leads });
    qc.invalidateQueries({ queryKey: qk.statsAll });
  };

  const industries = useMemo(
    () => Array.from(new Set([...(msgs?.map((m) => m.industry).filter(Boolean) as string[]) ?? [], ...settings.industries])),
    [msgs, settings.industries]
  );
  const visible = (msgs ?? []).filter((m) => (showArchived || !m.archived) && (!industry || (m.industry ?? "") === industry));
  const archivedCount = msgs?.filter((m) => m.archived).length ?? 0;

  function flash(t: string) {
    setToast(t);
    setTimeout(() => setToast(null), 2500);
  }

  async function loadStarters() {
    try {
      const d = await api<{ added: number }>("/api/opening-messages", { method: "POST", body: { starter: true } });
      flash(`Added ${d.added} starter template${d.added === 1 ? "" : "s"}`);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function setArchived(m: OpeningMessageDTO, archived: boolean) {
    try {
      await api(`/api/opening-messages/${m.id}`, { method: "PATCH", body: { archived } });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(m: OpeningMessageDTO) {
    if (!confirm(`Delete ${m.version}? This can't be undone.`)) return;
    try {
      await api(`/api/opening-messages/${m.id}`, { method: "DELETE" });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Opening messages"
        subtitle={isAdmin ? "Templates your team copies into LinkedIn. Each one has a version code, so the dashboard can show which message works best." : "Pick a message, fill in the blanks, copy it into LinkedIn."}
      >
        {isAdmin && <button className="btn-primary" onClick={() => setEditing("new")}>+ New template</button>}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap rounded-lg border border-line bg-white p-0.5">
          {["", ...industries].map((i) => (
            <button key={i || "all"} onClick={() => setIndustry(i)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${industry === i ? "bg-ink text-white" : "text-ink-soft hover:text-ink"}`}>
              {i || "All"}
            </button>
          ))}
        </div>
        {archivedCount > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-ink-soft">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived ({archivedCount})
          </label>
        )}
      </div>

      <ErrorNote message={error} />
      {toast && <div className="mb-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">✓ {toast}</div>}

      {!msgs ? (
        <Spinner />
      ) : msgs.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-ink-soft">No opening messages yet.</p>
          {isAdmin && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button className="btn-primary" onClick={loadStarters}>Load 6 starter templates</button>
              <button className="btn-ghost" onClick={() => setEditing("new")}>Write my own</button>
            </div>
          )}
          {isAdmin && <p className="mt-3 text-xs text-ink-soft">Starters: e-commerce, real estate and logistics openers (2 versions each) from the 3-industry test playbook.</p>}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visible.map((m) => (
            <div key={m.id} className={`card flex flex-col p-4 ${m.archived ? "opacity-60" : ""}`}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-ink px-2 py-0.5 font-mono text-xs font-semibold text-white">{m.version}</span>
                {m.industry && <Badge tone="brand">{m.industry}</Badge>}
                {m.archived && <Badge tone="gray">Archived</Badge>}
                <span className="ml-auto text-xs text-ink-soft">used on {m.leadsCount} lead{m.leadsCount === 1 ? "" : "s"}</span>
              </div>
              <h3 className="mb-2 text-sm font-semibold">{m.title}</h3>
              <div className="flex-1 rounded-lg bg-canvas p-3">
                <Highlighted body={m.body} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {!m.archived && <button className="btn-primary" onClick={() => setUsing(m)}>Fill in & copy</button>}
                {m.variables.length > 0 && <span className="text-xs text-ink-soft">{m.variables.length} blank{m.variables.length > 1 ? "s" : ""}: {m.variables.join(", ")}</span>}
                {isAdmin && (
                  <div className="ml-auto flex gap-1.5">
                    <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setEditing(m)}>Edit</button>
                    <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setArchived(m, !m.archived)}>{m.archived ? "Unarchive" : "Archive"}</button>
                    {m.leadsCount === 0 && <button className="btn-danger px-2.5 py-1.5 text-xs" onClick={() => remove(m)}>Delete</button>}
                  </div>
                )}
              </div>
            </div>
          ))}
          {visible.length === 0 && <p className="text-sm text-ink-soft">No templates for this industry yet.</p>}
        </div>
      )}

      {using && (
        <UseModal
          msg={using}
          onClose={() => setUsing(null)}
          onCopied={() => flash(`${using.version} copied. Paste it into LinkedIn.`)}
          onAddLead={(prefill) => {
            setUsing(null);
            setAddLead(prefill);
          }}
        />
      )}
      {editing && <EditorModal msg={editing === "new" ? null : editing} industries={industries} versions={(msgs ?? []).map((m) => m.version)} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {addLead && (
        <LeadModal
          lead={null}
          initial={addLead}
          onClose={() => setAddLead(null)}
          onSaved={(l) => {
            setAddLead(null);
            flash(`${l.name} added to Leads as "First message sent"`);
            load();
          }}
        />
      )}
    </div>
  );
}

/* ---------- Team member: fill the blanks, preview, copy ---------- */
function UseModal({ msg, onClose, onCopied, onAddLead }: { msg: OpeningMessageDTO; onClose: () => void; onCopied: () => void; onAddLead: (p: LeadPrefill) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(msg.variables.map((v) => [v, ""])));
  const [copied, setCopied] = useState(false);
  const missing = msg.variables.filter((v) => !values[v]?.trim());
  const text = fillTemplate(msg.body, values);

  async function copy(andAdd: boolean) {
    await copyText(text);
    setCopied(true);
    onCopied();
    if (andAdd) {
      const hints = leadHintsFromValues(values);
      onAddLead({ ...hints, industry: msg.industry, status: "messaged", openingMessage: msg.id });
    }
  }

  return (
    <Modal title={`${msg.version} · ${msg.title}`} onClose={onClose} wide>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-5">
        <div className="space-y-3 md:col-span-2">
          {msg.variables.length === 0 && <p className="text-sm text-ink-soft">This message has no blanks. Copy it as it is.</p>}
          {msg.variables.map((v, i) => (
            <div key={v}>
              <label className="label">{v}</label>
              <input
                className="input"
                value={values[v] ?? ""}
                autoFocus={i === 0}
                onChange={(e) => {
                  setValues({ ...values, [v]: e.target.value });
                  setCopied(false);
                }}
                placeholder={`Enter ${v.toLowerCase()}`}
              />
            </div>
          ))}
        </div>
        <div className="md:col-span-3">
          <div className="label">Preview</div>
          <div className="rounded-lg border border-line bg-canvas p-3">
            <Highlighted body={msg.body} values={values} />
          </div>
          <div className="mt-1 text-xs text-ink-soft">{text.length} characters</div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        {missing.length > 0 && <span className="mr-auto text-xs text-ink-soft">Fill in: {missing.join(", ")}</span>}
        {copied && <span className="mr-auto text-xs font-medium text-green-700">✓ Copied to clipboard</span>}
        <button className="btn-ghost" disabled={missing.length > 0} onClick={() => copy(false)}>Copy message</button>
        <button className="btn-primary" disabled={missing.length > 0} onClick={() => copy(true)} title="Copies the message and opens the lead form with this version filled in">
          Copy & add lead
        </button>
      </div>
    </Modal>
  );
}

/* ---------- Admin: create / edit a template ---------- */
/** "RE-V1" + existing ["RE-V1","RE-V2"] -> "RE-V3" */
function nextVersion(version: string, existing: string[]) {
  const base = version.replace(/\d+$/, "");
  const nums = existing
    .filter((v) => v.toUpperCase().startsWith(base.toUpperCase()))
    .map((v) => Number(v.slice(base.length)))
    .filter((n) => Number.isInteger(n));
  return `${base}${Math.max(0, ...nums) + 1}`;
}

function EditorModal({ msg, industries, versions, onClose, onSaved }: { msg: OpeningMessageDTO | null; industries: string[]; versions: string[]; onClose: () => void; onSaved: () => void }) {
  const [version, setVersion] = useState(msg?.version ?? "");
  const [title, setTitle] = useState(msg?.title ?? "");
  const [industry, setIndustry] = useState(msg?.industry ?? "");
  const [body, setBody] = useState(msg?.body ?? "Hi {{First name}}, I've noticed that most ");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const vars = extractVariables(body);
  const textChanged = msg && body.trim() !== msg.body.trim();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = { version, title, industry, body };
      if (msg) await api(`/api/opening-messages/${msg.id}`, { method: "PATCH", body: payload });
      else await api("/api/opening-messages", { method: "POST", body: payload });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={msg ? `Edit ${msg.version}` : "New opening message"} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="label">Version code *</label>
            <input className="input font-mono uppercase" value={version} onChange={(e) => setVersion(e.target.value.toUpperCase())} placeholder="RE-V3" required maxLength={30} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Title *</label>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Real estate: lost portal leads" required />
          </div>
          <div>
            <label className="label">Industry</label>
            <select className="input" value={industry} onChange={(e) => setIndustry(e.target.value)}>
              <option value="">Any</option>
              {industries.map((i) => <option key={i}>{i}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label">Message *</label>
          <textarea className="input min-h-48 font-mono text-[13px] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} required />
          <p className="mt-1 text-xs text-ink-soft">
            Put blanks in double curly brackets, e.g. <code className="rounded bg-canvas px-1">{"{{First name}}"}</code>, <code className="rounded bg-canvas px-1">{"{{Company}}"}</code>, <code className="rounded bg-canvas px-1">{"{{City}}"}</code>. Your team fills these in before copying.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-ink-soft">Blanks found:</span>
          {vars.length ? vars.map((v) => <Badge key={v} tone="brand">{v}</Badge>) : <span className="text-ink-soft">none</span>}
        </div>
        <div>
          <div className="label">Preview</div>
          <div className="rounded-lg border border-line bg-canvas p-3"><Highlighted body={body} /></div>
        </div>
        {textChanged && msg!.leadsCount > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {msg!.version} is already recorded on {msg!.leadsCount} lead{msg!.leadsCount > 1 ? "s" : ""}. For a real change in wording, create a new version instead (e.g. {nextVersion(msg!.version, versions)}) so the stats compare like with like. Small typo fixes are fine here.
          </div>
        )}
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : msg ? "Save changes" : "Create template"}</button>
        </div>
      </form>
    </Modal>
  );
}
