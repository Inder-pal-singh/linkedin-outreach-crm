"use client";

import { useState } from "react";
import { useApp } from "@/components/AppContext";
import { ErrorNote, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { WEEKDAY_NAMES } from "@/lib/dates";

export default function SettingsPage() {
  const { isAdmin, settings, refreshSettings } = useApp();
  const [workdays, setWorkdays] = useState<number[]>(settings.workdays);
  const [staleDays, setStaleDays] = useState(String(settings.staleDays));
  const [dailyTarget, setDailyTarget] = useState(String(settings.dailyTarget));
  const [timezone, setTimezone] = useState(settings.timezone);
  const [industries, setIndustries] = useState(settings.industries.join("\n"));
  const [bm, setBm] = useState({
    acceptance: String(settings.benchmarks.acceptance),
    interested: String(settings.benchmarks.interested),
    booking: String(settings.benchmarks.booking),
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/settings", {
        method: "PUT",
        body: {
          workdays,
          staleDays: Number(staleDays),
          dailyTarget: Number(dailyTarget),
          timezone,
          industries: industries.split(/\n|,/).map((s) => s.trim()).filter(Boolean),
          benchmarks: { acceptance: Number(bm.acceptance), interested: Number(bm.interested), booking: Number(bm.booking) },
        },
      });
      await refreshSettings();
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" subtitle={isAdmin ? "Rules for flags, targets and benchmarks." : "Only admins can change these."} />
      <form onSubmit={save}>
        <fieldset disabled={!isAdmin || busy} className="space-y-4">
          <section className="card space-y-4 p-5">
            <h2 className="text-sm font-semibold">Daily outreach</h2>
            <div>
              <label className="label">Workdays (missing a log on these days gets flagged)</label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_NAMES.map((n, i) => {
                  const on = workdays.includes(i);
                  return (
                    <button
                      type="button"
                      key={n}
                      onClick={() => setWorkdays(on ? workdays.filter((d) => d !== i) : [...workdays, i].sort())}
                      className={`btn px-3 py-1.5 ${on ? "bg-ink text-white" : "border border-line bg-white text-ink-soft"}`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="label">Daily request target per person</label>
                <input className="input" type="number" min={0} value={dailyTarget} onChange={(e) => setDailyTarget(e.target.value)} />
              </div>
              <div>
                <label className="label">Flag a lead after (days without a status change)</label>
                <input className="input" type="number" min={1} value={staleDays} onChange={(e) => setStaleDays(e.target.value)} />
              </div>
              <div>
                <label className="label">Team timezone</label>
                <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Kolkata" />
              </div>
            </div>
          </section>

          <section className="card space-y-4 p-5">
            <h2 className="text-sm font-semibold">Benchmarks (from the sales call, minimums)</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="label">Acceptance rate %</label>
                <input className="input" type="number" min={0} max={100} value={bm.acceptance} onChange={(e) => setBm({ ...bm, acceptance: e.target.value })} />
              </div>
              <div>
                <label className="label">Admitted problem % (of messaged)</label>
                <input className="input" type="number" min={0} max={100} value={bm.interested} onChange={(e) => setBm({ ...bm, interested: e.target.value })} />
              </div>
              <div>
                <label className="label">Meeting booked % (of admitted)</label>
                <input className="input" type="number" min={0} max={100} value={bm.booking} onChange={(e) => setBm({ ...bm, booking: e.target.value })} />
              </div>
            </div>
          </section>

          <section className="card space-y-2 p-5">
            <h2 className="text-sm font-semibold">Industries</h2>
            <label className="label">One per line. These appear in the lead form and filters.</label>
            <textarea className="input min-h-28" value={industries} onChange={(e) => setIndustries(e.target.value)} />
          </section>

          <ErrorNote message={error} />
          {isAdmin && (
            <div className="flex items-center gap-3">
              <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
              {saved && <span className="text-sm font-medium text-green-700">✓ Saved</span>}
            </div>
          )}
        </fieldset>
      </form>
    </div>
  );
}
