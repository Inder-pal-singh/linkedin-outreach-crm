"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppContext";
import LeadModal from "@/components/LeadModal";
import { Badge, ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { initials } from "@/lib/api";
import { useLeads, useMoveLead } from "@/lib/queries";
import { STAGES, StageKey } from "@/lib/stages";
import type { LeadDTO } from "@/lib/types";

function LeadsBoard() {
  const { me, isAdmin, settings, activeUsers } = useApp();
  const params = useSearchParams();
  const { data: leads, error: loadError } = useLeads();
  const moveLead = useMoveLead();
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [owner, setOwner] = useState("all");
  const [industry, setIndustry] = useState("");
  const [staleOnly, setStaleOnly] = useState(params.get("stale") === "1");
  const [editing, setEditing] = useState<LeadDTO | "new" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<StageKey | null>(null);

  const filtered = useMemo(() => {
    if (!leads) return [];
    const term = q.trim().toLowerCase();
    return leads.filter(
      (l) =>
        (owner === "all" || (owner === "me" ? l.owner.id === me.id : l.owner.id === owner)) &&
        (!industry || (l.industry ?? "") === industry) &&
        (!staleOnly || l.stale) &&
        (!term || [l.name, l.company, l.email, l.notes].some((v) => v?.toLowerCase().includes(term)))
    );
  }, [leads, q, owner, industry, staleOnly, me.id]);

  const staleCount = leads?.filter((l) => l.stale).length ?? 0;

  function move(id: string, status: StageKey) {
    const lead = leads?.find((l) => l.id === id);
    if (!lead || lead.status === status) return;
    if (!isAdmin && lead.owner.id !== me.id) {
      setError(`Only ${lead.owner.name} or an admin can move this lead.`);
      return;
    }
    setError(null);
    moveLead.mutate({ id, status }, { onError: (e) => setError(e.message) }); // optimistic; rolls back on error
  }

  const industryOptions = Array.from(new Set([...settings.industries, ...(leads?.map((l) => l.industry).filter(Boolean) as string[]) ?? []]));

  return (
    <div>
      <PageHeader title="Leads" subtitle={`${filtered.length} shown · drag a card to change its status · flagged after ${settings.staleDays} days with no status change`}>
        <button className="btn-primary" onClick={() => setEditing("new")}>+ Add lead</button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-60" placeholder="Search name, company, notes…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="all">Everyone</option>
          <option value="me">My leads</option>
          {activeUsers.filter((u) => u.id !== me.id).map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
        <select className="input w-auto" value={industry} onChange={(e) => setIndustry(e.target.value)}>
          <option value="">All industries</option>
          {industryOptions.map((i) => <option key={i}>{i}</option>)}
        </select>
        <button
          onClick={() => setStaleOnly(!staleOnly)}
          className={`btn ${staleOnly ? "bg-red-600 text-white hover:bg-red-700" : "border border-red-200 bg-white text-red-600 hover:bg-red-50"}`}
        >
          ⚠ Stale only {staleCount > 0 && `(${staleCount})`}
        </button>
      </div>

      <ErrorNote message={error ?? loadError?.message ?? null} />

      {!leads ? (
        <Spinner />
      ) : (
        <div className="-mx-4 mt-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex min-w-max gap-3">
            {STAGES.map((s) => {
              const items = filtered.filter((l) => l.status === s.key);
              const value = items.reduce((sum, l) => sum + (l.dealValue ?? 0), 0);
              return (
                <div
                  key={s.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOverCol(s.key);
                  }}
                  onDragLeave={() => setOverCol((c) => (c === s.key ? null : c))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOverCol(null);
                    const id = e.dataTransfer.getData("text/plain") || dragId;
                    if (id) move(id, s.key);
                  }}
                  className={`flex w-72 shrink-0 flex-col rounded-xl border bg-white/60 transition ${overCol === s.key ? "border-brand bg-brand-50/60" : "border-line"}`}
                >
                  <div className="border-b border-line px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                      <span className="text-sm font-semibold">{s.label}</span>
                      <span className="ml-auto rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-ink-soft">{items.length}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-ink-soft">
                      {s.hint}
                      {value > 0 && <> · {value.toLocaleString("en-IN")}</>}
                    </div>
                  </div>
                  <div className="flex min-h-32 flex-col gap-2 p-2">
                    {items.map((l) => (
                      <button
                        key={l.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", l.id);
                          setDragId(l.id);
                        }}
                        onDragEnd={() => setDragId(null)}
                        onClick={() => setEditing(l)}
                        className={`cursor-grab rounded-lg border bg-white p-3 text-left shadow-sm transition hover:shadow active:cursor-grabbing ${
                          l.stale ? "border-red-300 ring-1 ring-red-200" : "border-line"
                        } ${dragId === l.id ? "opacity-50" : ""}`}
                      >
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{l.name}</div>
                            {(l.company || l.title) && <div className="truncate text-xs text-ink-soft">{[l.title, l.company].filter(Boolean).join(" · ")}</div>}
                          </div>
                          <span title={l.owner.name} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-white">
                            {initials(l.owner.name)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {l.industry && <Badge tone="brand">{l.industry}</Badge>}
                          {(l.openingMessage?.version || l.messageVersion) && (
                            <span title={l.openingMessage?.title ? `Opening message: ${l.openingMessage.title}` : undefined}>
                              <Badge>✉ {l.openingMessage?.version ?? l.messageVersion}</Badge>
                            </span>
                          )}
                          {l.stale ? <Badge tone="red">⚠ Stale {l.daysInStatus}d</Badge> : <span className="text-[11px] text-ink-soft">{l.daysInStatus === 0 ? "today" : `${l.daysInStatus}d in stage`}</span>}
                        </div>
                        {l.nextStep && <div className="mt-1.5 truncate text-[11px] text-ink-soft">→ {l.nextStep}</div>}
                      </button>
                    ))}
                    {items.length === 0 && <div className="py-6 text-center text-xs text-stone-400">Drop leads here</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {editing && (
        <LeadModal
          lead={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
          onDeleted={() => setEditing(null)}
        />
      )}
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <LeadsBoard />
    </Suspense>
  );
}
