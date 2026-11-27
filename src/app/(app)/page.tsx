"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/AppContext";
import dynamic from "next/dynamic";
import { ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { fmtNum, fmtPct } from "@/lib/api";
import { fmtDay, fmtShort } from "@/lib/dates";
import { stageMeta } from "@/lib/stages";
import { useStats, type StatsParams } from "@/lib/queries";

// The chart library is large; load it separately so the numbers show instantly and charts follow.
const chartSlot = () => <div className="h-60 animate-pulse rounded-lg bg-canvas" />;
const OutreachBars = dynamic(() => import("@/components/Charts").then((m) => m.OutreachBars), { ssr: false, loading: chartSlot });
const RateLine = dynamic(() => import("@/components/Charts").then((m) => m.RateLine), { ssr: false, loading: chartSlot });

/** Below this many messaged leads, a version's rates are too noisy to judge. */
const MIN_SAMPLE = 20;

const PRESETS = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
  { key: "custom", label: "Custom" },
];

function Verdict({ value, target }: { value: number | null; target: number }) {
  if (value === null) return <span className="text-xs text-ink-soft">No data yet</span>;
  const ok = value >= target;
  return (
    <span className={`text-xs font-medium ${ok ? "text-green-700" : "text-red-600"}`}>
      {ok ? "▲ On target" : "▼ Below target"} · benchmark {target}%
    </span>
  );
}

function Tile({ label, value, sub, alert }: { label: string; value: string; sub?: React.ReactNode; alert?: boolean }) {
  return (
    <div className={`card p-4 ${alert ? "border-red-200 bg-red-50/40" : ""}`}>
      <div className="text-xs font-medium text-ink-soft">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${alert ? "text-red-700" : ""}`}>{value}</div>
      {sub && <div className="mt-1">{sub}</div>}
    </div>
  );
}

export default function Dashboard() {
  const { activeUsers, settings, isAdmin, me } = useApp();
  const [preset, setPreset] = useState("30");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [userId, setUserId] = useState("");
  const [industry, setIndustry] = useState("");
  const [view, setView] = useState<"chart" | "table">("chart");

  // Only set keys go into the query key, so the default view matches the sidebar hover prefetch.
  const params: StatsParams = preset === "custom" ? {} : { span: preset }; // server anchors spans to "today" in the team timezone
  if (preset === "custom") {
    if (from) params.from = from;
    if (to) params.to = to;
  }
  if (userId) params.userId = userId;
  if (industry) params.industry = industry;
  const { data: stats, error: queryError, isPlaceholderData } = useStats(params);
  const error = queryError?.message ?? null;

  if (!stats) return <><PageHeader title="Dashboard" /><ErrorNote message={error} />{!error && <Spinner />}</>;

  const s = stats;
  const b = s.benchmarks;
  const myFlags = s.flaggedDays.filter((f) => f.userId === me.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={
          <>
            {fmtDay(s.range.from)} – {fmtDay(s.range.to)}
            {isPlaceholderData && <span className="ml-2 text-xs">loading…</span>}
          </>
        }
      >
        <div className="flex rounded-lg border border-line bg-white p-0.5">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => {
                setPreset(p.key);
                if (p.key === "custom") {
                  setFrom(s.range.from);
                  setTo(s.range.to);
                }
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${preset === p.key ? "bg-ink text-white" : "text-ink-soft hover:text-ink"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === "custom" && (
          <>
            <input type="date" className="input w-auto py-1.5" value={from} max={to || s.range.today} onChange={(e) => setFrom(e.target.value)} />
            <input type="date" className="input w-auto py-1.5" value={to} min={from} max={s.range.today} onChange={(e) => setTo(e.target.value)} />
          </>
        )}
        <select className="input w-auto py-1.5" value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="">Whole team</option>
          {activeUsers.map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
        <select className="input w-auto py-1.5" value={industry} onChange={(e) => setIndustry(e.target.value)} title="Industry filters lead stats only; outreach logs aren't split by industry">
          <option value="">All industries</option>
          {settings.industries.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </PageHeader>

      <ErrorNote message={error} />

      {myFlags.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          ⚠ You have {myFlags.length} flagged day{myFlags.length > 1 ? "s" : ""} in this period.{" "}
          <Link href="/activity" className="font-medium underline">Fill them in</Link>
        </div>
      )}

      {/* Outreach */}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink-soft uppercase tracking-wide">LinkedIn outreach</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label="Requests sent" value={fmtNum(s.outreach.sent)} sub={<span className="text-xs text-ink-soft">{s.outreach.avgSentPerWorkday ?? "–"} per workday · target {s.outreach.dailyTarget}</span>} />
          <Tile label="Accepted" value={fmtNum(s.outreach.accepted)} />
          <Tile label="Acceptance rate" value={fmtPct(s.rates.acceptance)} sub={<Verdict value={s.rates.acceptance} target={b.acceptance} />} />
          <Tile label="Days on target" value={fmtPct(s.outreach.targetHitRate)} sub={<span className="text-xs text-ink-soft">≥ {s.outreach.dailyTarget} requests sent</span>} />
          <Tile label="Days logged" value={`${s.outreach.daysLogged}/${s.outreach.workdays}`} sub={<span className="text-xs text-ink-soft">person-workdays so far</span>} />
          <Tile label="Flagged days" value={fmtNum(s.outreach.flaggedDays)} alert={s.outreach.flaggedDays > 0} sub={<span className="text-xs text-ink-soft">missed or 0 sent</span>} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Requests sent vs accepted, per day</h3>
            <button className="text-xs text-ink-soft hover:text-brand" onClick={() => setView(view === "chart" ? "table" : "chart")}>
              {view === "chart" ? "Show table" : "Show chart"}
            </button>
          </div>
          {view === "chart" ? (
            <OutreachBars data={s.series} />
          ) : (
            <div className="max-h-60 overflow-y-auto">
              <table className="w-full">
                <thead><tr className="border-b border-line"><th className="th">Day</th><th className="th text-right">Sent</th><th className="th text-right">Accepted</th><th className="th text-right">Rate</th></tr></thead>
                <tbody>
                  {[...s.series].reverse().map((p) => (
                    <tr key={p.date} className="border-b border-line last:border-0">
                      <td className="td">{fmtDay(p.date)}</td>
                      <td className="td text-right tabular-nums">{p.sent}</td>
                      <td className="td text-right tabular-nums">{p.accepted}</td>
                      <td className="td text-right tabular-nums">{fmtPct(p.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="card p-4">
          <h3 className="mb-2 text-sm font-semibold">Acceptance rate, per day</h3>
          <RateLine data={s.series} benchmark={b.acceptance} />
        </div>
      </section>

      {/* Pipeline */}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink-soft uppercase tracking-wide">Conversations & meetings</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label="Reply rate" value={fmtPct(s.rates.reply)} sub={<span className="text-xs text-ink-soft">any reply ÷ messaged</span>} />
          <Tile label="Admitted problem" value={fmtPct(s.rates.interested)} sub={<Verdict value={s.rates.interested} target={b.interested} />} />
          <Tile label="Meeting booked" value={fmtPct(s.rates.booking)} sub={<Verdict value={s.rates.booking} target={b.booking} />} />
          <Tile label="Show-up rate" value={fmtPct(s.rates.show)} sub={<span className="text-xs text-ink-soft">done ÷ booked</span>} />
          <Tile label="Win rate" value={fmtPct(s.rates.win)} sub={<span className="text-xs text-ink-soft">won ÷ meetings done</span>} />
          <Tile label="Meetings per 100 requests" value={s.rates.meetingsPer100Requests === null ? "–" : String(s.rates.meetingsPer100Requests)} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="card p-4 xl:col-span-3">
          <h3 className="text-sm font-semibold">Funnel</h3>
          <p className="mb-3 text-xs text-ink-soft">Leads added in this period, by the furthest stage they reached. % = conversion from the stage above.</p>
          <div className="space-y-2">
            {s.funnel.map((f) => {
              const top = Math.max(s.funnel[0].count, 1);
              return (
                <div key={f.key} className="flex items-center gap-3">
                  <div className="w-36 shrink-0 text-xs text-ink-soft">{f.label}</div>
                  <div className="h-6 flex-1 rounded bg-canvas">
                    <div className="h-6 rounded-r" style={{ width: `${Math.max((f.count / top) * 100, f.count ? 2 : 0)}%`, background: stageMeta(f.key).color }} title={`${f.count} leads`} />
                  </div>
                  <div className="w-10 text-right text-sm font-medium tabular-nums">{f.count}</div>
                  <div className="w-14 text-right text-xs text-ink-soft tabular-nums">{f.convFromPrev === null ? "" : fmtPct(f.convFromPrev)}</div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:col-span-2 xl:grid-cols-2 xl:content-start">
          <Tile label="Open leads (now)" value={fmtNum(s.pipeline.open)} />
          <Tile label="Stale leads (now)" value={fmtNum(s.pipeline.stale)} alert={s.pipeline.stale > 0} sub={<Link href="/leads?stale=1" className="text-xs font-medium text-brand hover:underline">Review →</Link>} />
          <Tile label="Open pipeline value" value={fmtNum(s.pipeline.openValue)} />
          <Tile label="Won value (period)" value={fmtNum(s.pipeline.wonValue)} />
        </div>
      </section>

      {/* Per person */}
      <section className="card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h3 className="text-sm font-semibold">By team member</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line bg-canvas/60">
                <th className="th">Member</th>
                <th className="th text-right">Sent</th>
                <th className="th text-right">Accepted</th>
                <th className="th text-right">Accept %</th>
                <th className="th text-right">Days logged</th>
                <th className="th text-right">Flagged</th>
                <th className="th text-right">Leads</th>
                <th className="th text-right">Messaged</th>
                <th className="th text-right">Admitted</th>
                <th className="th text-right">Admit %</th>
                <th className="th text-right">Meetings</th>
                <th className="th text-right">Won</th>
                <th className="th text-right">Stale</th>
              </tr>
            </thead>
            <tbody>
              {s.perUser.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="td font-medium">{u.name}</td>
                  <td className="td text-right tabular-nums">{u.sent}</td>
                  <td className="td text-right tabular-nums">{u.accepted}</td>
                  <td className={`td text-right tabular-nums ${u.acceptanceRate !== null && u.acceptanceRate < b.acceptance ? "text-red-600" : ""}`}>{fmtPct(u.acceptanceRate)}</td>
                  <td className="td text-right tabular-nums">{u.logged}/{u.workdays}</td>
                  <td className="td text-right tabular-nums">{u.flagged > 0 ? <span className="font-semibold text-red-600">⚠ {u.flagged}</span> : "0"}</td>
                  <td className="td text-right tabular-nums">{u.leads}</td>
                  <td className="td text-right tabular-nums">{u.messaged}</td>
                  <td className="td text-right tabular-nums">{u.interested}</td>
                  <td className="td text-right tabular-nums">{fmtPct(u.interestedRate)}</td>
                  <td className="td text-right tabular-nums">{u.meetings}</td>
                  <td className="td text-right tabular-nums">{u.won}</td>
                  <td className="td text-right tabular-nums">{u.stale > 0 ? <span className="font-semibold text-red-600">⚠ {u.stale}</span> : "0"}</td>
                </tr>
              ))}
              {s.perUser.length === 0 && (
                <tr><td colSpan={13} className="td py-8 text-center text-ink-soft">No team members yet.{isAdmin && <> <Link href="/team" className="text-brand underline">Add one</Link></>}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per industry */}
      <section className="card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h3 className="text-sm font-semibold">By industry</h3>
          <p className="text-xs text-ink-soft">Use this to pick the winner of the 3-industry test.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line bg-canvas/60">
                <th className="th">Industry</th>
                <th className="th text-right">Leads</th>
                <th className="th text-right">Messaged</th>
                <th className="th text-right">Replied</th>
                <th className="th text-right">Reply %</th>
                <th className="th text-right">Admitted</th>
                <th className="th text-right">Admit %</th>
                <th className="th text-right">Meetings</th>
                <th className="th text-right">Booking %</th>
                <th className="th text-right">Won</th>
              </tr>
            </thead>
            <tbody>
              {s.perIndustry.map((r) => (
                <tr key={r.industry} className="border-b border-line last:border-0">
                  <td className="td font-medium">{r.industry}</td>
                  <td className="td text-right tabular-nums">{r.leads}</td>
                  <td className="td text-right tabular-nums">{r.messaged}</td>
                  <td className="td text-right tabular-nums">{r.replied}</td>
                  <td className="td text-right tabular-nums">{fmtPct(r.replyRate)}</td>
                  <td className="td text-right tabular-nums">{r.interested}</td>
                  <td className="td text-right tabular-nums">{fmtPct(r.interestedRate)}</td>
                  <td className="td text-right tabular-nums">{r.meetings}</td>
                  <td className="td text-right tabular-nums">{fmtPct(r.bookingRate)}</td>
                  <td className="td text-right tabular-nums">{r.won}</td>
                </tr>
              ))}
              {s.perIndustry.length === 0 && <tr><td colSpan={10} className="td py-8 text-center text-ink-soft">No leads added in this period yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per opening message */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold">By opening message</h3>
            <p className="text-xs text-ink-soft">
              Which version gets people to admit the problem. Best first. Versions with fewer than {MIN_SAMPLE} messaged leads are marked &quot;too early&quot;.
            </p>
          </div>
          <Link href="/messages" className="text-xs font-medium text-brand hover:underline">Manage templates →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line bg-canvas/60">
                <th className="th">Version</th>
                <th className="th text-right">Leads</th>
                <th className="th text-right">Messaged</th>
                <th className="th text-right">Replied</th>
                <th className="th text-right">Reply %</th>
                <th className="th text-right">Admitted</th>
                <th className="th text-right">Admit %</th>
                <th className="th text-right">Meetings</th>
                <th className="th text-right">Booking %</th>
                <th className="th text-right">Meetings / 100 msgs</th>
                <th className="th text-right">Won</th>
              </tr>
            </thead>
            <tbody>
              {s.perMessage.map((r, i) => {
                const early = r.id !== null && r.messaged < MIN_SAMPLE;
                const best = i === 0 && r.id !== null && !early && r.interestedRate !== null;
                return (
                  <tr key={r.id ?? "none"} className={`border-b border-line last:border-0 ${r.id === null ? "text-ink-soft" : ""}`}>
                    <td className="td">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-xs font-semibold ${r.id ? "" : "italic"}`}>{r.version}</span>
                        {best && <span className="rounded bg-green-50 px-1.5 py-0.5 text-[11px] font-medium text-green-700">★ Best so far</span>}
                        {early && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">too early</span>}
                        {r.archived && <span className="text-[11px] text-ink-soft">(archived)</span>}
                      </div>
                      {r.title && <div className="max-w-64 truncate text-xs text-ink-soft">{r.title}</div>}
                    </td>
                    <td className="td text-right tabular-nums">{r.leads}</td>
                    <td className="td text-right tabular-nums">{r.messaged}</td>
                    <td className="td text-right tabular-nums">{r.replied}</td>
                    <td className="td text-right tabular-nums">{fmtPct(r.replyRate)}</td>
                    <td className="td text-right tabular-nums">{r.interested}</td>
                    <td className={`td text-right font-medium tabular-nums ${r.interestedRate !== null && r.id ? (r.interestedRate >= b.interested ? "text-green-700" : "text-red-600") : ""}`}>
                      {fmtPct(r.interestedRate)}
                    </td>
                    <td className="td text-right tabular-nums">{r.meetings}</td>
                    <td className="td text-right tabular-nums">{fmtPct(r.bookingRate)}</td>
                    <td className="td text-right tabular-nums">{r.meetingsPer100 ?? "–"}</td>
                    <td className="td text-right tabular-nums">{r.won}</td>
                  </tr>
                );
              })}
              {s.perMessage.length === 0 && (
                <tr><td colSpan={11} className="td py-8 text-center text-ink-soft">No leads added in this period yet. Pick the opening message version when you add a lead.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {s.perMessage.some((r) => r.id === null && r.leads > 0) && (
          <p className="border-t border-line px-4 py-2 text-xs text-ink-soft">
            &quot;Not recorded&quot; = leads added without picking an opening message. Ask the team to always pick one, or the comparison gets weaker.
          </p>
        )}
      </section>

      {/* Alerts */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="border-b border-line px-4 py-3">
            <h3 className="text-sm font-semibold">⚠ Flagged outreach days</h3>
            <p className="text-xs text-ink-soft">Workdays with nothing logged, or 0 requests sent.</p>
          </div>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {s.flaggedDays.map((f) => (
              <li key={`${f.userId}${f.date}`} className="flex items-center gap-3 px-4 py-2 text-sm">
                <span className="font-medium">{f.name}</span>
                <span className="text-ink-soft">{fmtDay(f.date)}</span>
                <span className="ml-auto text-xs font-medium text-red-600">{f.reason === "missed" ? "Not logged" : "0 sent"}</span>
              </li>
            ))}
            {s.flaggedDays.length === 0 && <li className="px-4 py-6 text-center text-sm text-green-700">✓ No flagged days</li>}
          </ul>
        </div>
        <div className="card overflow-hidden">
          <div className="border-b border-line px-4 py-3">
            <h3 className="text-sm font-semibold">⚠ Stale leads</h3>
            <p className="text-xs text-ink-soft">Open leads with no status change for more than {settings.staleDays} days.</p>
          </div>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {s.staleLeads.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                <span className="min-w-0 truncate font-medium">{l.name}{l.company ? <span className="font-normal text-ink-soft"> · {l.company}</span> : null}</span>
                <span className="shrink-0 text-xs text-ink-soft">{stageMeta(l.status).label} · {l.owner}</span>
                <span className="ml-auto shrink-0 text-xs font-medium text-red-600">{l.days}d</span>
              </li>
            ))}
            {s.staleLeads.length === 0 && <li className="px-4 py-6 text-center text-sm text-green-700">✓ Every open lead is up to date</li>}
          </ul>
        </div>
      </section>

      <p className="text-xs text-ink-soft">
        Benchmarks are the minimums from the sales call: {b.acceptance}% acceptance, {b.interested}% admitting the problem, {b.booking}% booking a meeting. Period: {fmtShort(s.range.from)} – {fmtShort(s.range.to)}.
      </p>
    </div>
  );
}
