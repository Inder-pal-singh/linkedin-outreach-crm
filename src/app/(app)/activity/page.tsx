"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppContext";
import { ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { fmtPct } from "@/lib/api";
import { addDays, fmtDay, fmtShort, weekday, WEEKDAY_NAMES } from "@/lib/dates";
import { useDailyLogs, useSaveDailyLog } from "@/lib/queries";
import type { DayStatus } from "@/lib/types";

const CELL_STYLE: Record<DayStatus, string> = {
  ok: "bg-green-50 text-green-800",
  missed: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
  zero: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
  pending: "bg-amber-50 text-amber-700",
  off: "bg-stone-50 text-stone-400",
  before: "bg-white text-stone-300",
};

export default function ActivityPage() {
  const { me, isAdmin, settings } = useApp();
  const [end, setEnd] = useState<string | null>(null);
  const { data: grid, error: loadError, isPlaceholderData } = useDailyLogs(end);
  const saveLog = useSaveDailyLog();

  // Entry form
  const [who, setWho] = useState(me.id);
  const [pickedDate, setDate] = useState<string>("");
  const date = pickedDate || grid?.today || "";
  const [sent, setSent] = useState("");
  const [acc, setAcc] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const error = saveLog.error?.message ?? loadError?.message ?? null;

  // Prefill the form when the person/date changes. Background refreshes of the grid
  // must not overwrite what someone is typing, so only prefill once per person+date.
  const prefilled = useRef("");
  useEffect(() => {
    if (!grid || !date) return;
    const key = `${who}|${date}`;
    if (prefilled.current === key) return;
    const cell = grid.rows.find((r) => r.user.id === who)?.days.find((d) => d.date === date);
    if (!cell) return;
    prefilled.current = key;
    setSent(cell.requestsSent != null ? String(cell.requestsSent) : "");
    setAcc(cell.accepted != null ? String(cell.accepted) : "");
    setNote(cell.note ?? "");
  }, [grid, who, date]);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setSaved(null);
    saveLog.mutate(
      { userId: who, date, requestsSent: sent, accepted: acc, note },
      { onSuccess: () => setSaved(`Saved for ${fmtDay(date)}`) }
    );
  }
  const saving = saveLog.isPending;

  function pick(userId: string, d: string) {
    if (!isAdmin && userId !== me.id) return;
    if (grid && d > grid.today) return;
    setWho(userId);
    setDate(d);
    setSaved(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (!grid) return <><PageHeader title="Daily outreach" /><ErrorNote message={error} />{!error && <Spinner />}</>;

  const myToday = grid.rows.find((r) => r.user.id === me.id)?.days.find((d) => d.date === grid.today);
  const sentN = Number(sent) || 0;
  const accN = Number(acc) || 0;
  const people = grid.rows.filter((r) => r.user.active);
  const workdayNames = settings.workdays.map((d) => WEEKDAY_NAMES[d]).join(", ");

  return (
    <div>
      <PageHeader
        title="Daily outreach"
        subtitle={`Log connection requests sent and accepted every workday (${workdayNames}). Days with no entry, or 0 requests sent, are flagged.`}
      />

      {myToday && myToday.status === "pending" && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          You haven&apos;t logged today yet. Target: {grid.dailyTarget} requests.
        </div>
      )}

      <form onSubmit={save} className="card mb-6 grid grid-cols-2 gap-3 p-4 md:grid-cols-3 xl:grid-cols-6 xl:items-end">
        {isAdmin && (
          <div className="col-span-2 xl:col-span-1">
            <label className="label">Team member</label>
            <select className="input" value={who} onChange={(e) => setWho(e.target.value)}>
              {people.map((r) => (
                <option key={r.user.id} value={r.user.id}>{r.user.id === me.id ? `${r.user.name} (me)` : r.user.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="col-span-2 xl:col-span-1">
          <label className="label">Date</label>
          <input className="input" type="date" value={date} max={grid.today} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div>
          <label className="label">Requests sent</label>
          <input className="input" type="number" min={0} inputMode="numeric" value={sent} onChange={(e) => setSent(e.target.value)} required placeholder="0" />
        </div>
        <div>
          <label className="label">Accepted</label>
          <input className="input" type="number" min={0} inputMode="numeric" value={acc} onChange={(e) => setAcc(e.target.value)} required placeholder="0" />
        </div>
        <div className={`col-span-2 ${isAdmin ? "xl:col-span-1" : "xl:col-span-2"}`}>
          <label className="label">Note (optional)</label>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Leave, sick, LinkedIn limit…" />
        </div>
        <div className="col-span-2 xl:col-span-1">
          <button className="btn-primary w-full" disabled={saving}>{saving ? "Saving…" : "Save day"}</button>
        </div>
        <div className="col-span-2 text-xs text-ink-soft xl:col-span-6">
          {sentN > 0 ? <>Acceptance for this entry: <b>{Math.round((accN / sentN) * 1000) / 10}%</b>. </> : null}
          &quot;Accepted&quot; = new acceptances that came in that day, even from requests sent earlier.
          {saved && <span className="ml-2 font-medium text-green-700">✓ {saved}</span>}
        </div>
        <div className="col-span-2 xl:col-span-6"><ErrorNote message={error} /></div>
      </form>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          Team log · {fmtShort(grid.from)} – {fmtShort(grid.to)}
          {isPlaceholderData && <span className="ml-2 text-xs font-normal text-ink-soft">loading…</span>}
        </h2>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setEnd(addDays(grid.to, -14))}>← Previous 2 weeks</button>
          <button className="btn-ghost" disabled={grid.to >= grid.today} onClick={() => setEnd(addDays(grid.to, 14) > grid.today ? null : addDays(grid.to, 14))}>Next →</button>
        </div>
      </div>

      <div className={`card overflow-x-auto transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-line">
              <th className="th sticky left-0 z-10 bg-white">Member</th>
              {grid.days.map((d) => (
                <th key={d} className={`px-1 py-2 text-center text-[11px] font-medium ${grid.workdays.includes(weekday(d)) ? "text-ink-soft" : "text-stone-300"} ${d === grid.today ? "text-brand" : ""}`}>
                  <div>{WEEKDAY_NAMES[weekday(d)]}</div>
                  <div>{Number(d.slice(8))}</div>
                </th>
              ))}
              <th className="th text-right">Sent</th>
              <th className="th text-right">Accepted</th>
              <th className="th text-right">Rate</th>
              <th className="th text-right">Flags</th>
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((r) => {
              const totSent = r.days.reduce((s, d) => s + (d.requestsSent ?? 0), 0);
              const totAcc = r.days.reduce((s, d) => s + (d.accepted ?? 0), 0);
              const flags = r.days.filter((d) => d.status === "missed" || d.status === "zero").length;
              const editable = isAdmin || r.user.id === me.id;
              return (
                <tr key={r.user.id} className="border-b border-line last:border-0">
                  <td className="td sticky left-0 z-10 bg-white font-medium">
                    {r.user.name}
                    {!r.user.active && <span className="ml-1 text-xs text-ink-soft">(inactive)</span>}
                  </td>
                  {r.days.map((c) => {
                    const label =
                      c.status === "missed" ? "✕" : c.status === "pending" ? "·" : c.requestsSent != null ? `${c.requestsSent}/${c.accepted}` : c.status === "off" ? "" : "";
                    const title =
                      c.status === "missed" ? "Missed: nothing logged" : c.status === "zero" ? "Flagged: 0 requests sent" : c.status === "pending" ? "Today, not logged yet" : c.requestsSent != null ? `${c.requestsSent} sent, ${c.accepted} accepted${c.note ? ` · ${c.note}` : ""}` : c.status === "off" ? "Day off" : "";
                    return (
                      <td key={c.date} className="p-0.5">
                        <button
                          title={title}
                          onClick={() => pick(r.user.id, c.date)}
                          disabled={!editable || c.status === "before"}
                          className={`h-9 w-full min-w-11 rounded text-[11px] font-medium tabular-nums ${CELL_STYLE[c.status]} ${editable && c.status !== "before" ? "hover:ring-2 hover:ring-brand/40" : "cursor-default"} ${who === r.user.id && date === c.date ? "ring-2 ring-brand" : ""}`}
                        >
                          {label}
                          {c.note && c.status !== "missed" ? "•" : ""}
                        </button>
                      </td>
                    );
                  })}
                  <td className="td text-right tabular-nums">{totSent}</td>
                  <td className="td text-right tabular-nums">{totAcc}</td>
                  <td className="td text-right tabular-nums">{fmtPct(totSent ? Math.round((totAcc / totSent) * 1000) / 10 : null)}</td>
                  <td className="td text-right">{flags > 0 ? <span className="font-semibold text-red-600">⚠ {flags}</span> : <span className="text-green-700">✓</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap gap-3 text-xs text-ink-soft">
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-green-100 align-middle" />sent/accepted</span>
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-red-100 ring-1 ring-red-200 align-middle" />✕ missed, or 0 sent (flagged)</span>
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-amber-100 align-middle" />today, not logged yet</span>
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-stone-100 align-middle" />day off</span>
        <span>Click a cell to fill or fix that day.</span>
      </div>
    </div>
  );
}
