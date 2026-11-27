import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { DailyLog, ILead, Lead, User } from "@/lib/models";
import { addDays, dateKey, daysInRange, isDateKey } from "@/lib/dates";
import { dayStatus, isFlagged } from "@/lib/dayStatus";
import { isStale, messageMap } from "@/lib/dto";
import { getAuthUser, getSettings, json, unauthorized } from "@/lib/server";
import { CLOSED_STAGES, FUNNEL, stageMeta, stageRank } from "@/lib/stages";
import type { StatsDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export async function GET(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const settings = await getSettings();
  const tz = settings.timezone;
  const today = dateKey(new Date(), tz);

  const url = new URL(req.url);
  const to = isDateKey(url.searchParams.get("to")) ? url.searchParams.get("to")! : today;
  const span = Math.min(Math.max(Number(url.searchParams.get("span")) || 30, 1), 400);
  let from = isDateKey(url.searchParams.get("from")) ? url.searchParams.get("from")! : addDays(to, -(span - 1));
  if (from > to) from = to;
  if (daysInRange(from, to).length > 400) from = addDays(to, -399);
  const userParam = url.searchParams.get("userId");
  const userId = userParam && isValidObjectId(userParam) ? userParam : null;
  const industry = url.searchParams.get("industry") || null;

  await connectDB();
  const allUsers = await User.find({}).sort({ createdAt: 1 }).lean();
  const users = allUsers.filter((u) => (userId ? String(u._id) === userId : true));
  const userIds = users.map((u) => u._id);
  const nameOf = new Map(allUsers.map((u) => [String(u._id), u.name]));

  // Pad the UTC window by a day each side, then filter precisely by team-timezone day.
  const windowStart = new Date(new Date(`${from}T00:00:00Z`).getTime() - DAY);
  const windowEnd = new Date(new Date(`${to}T23:59:59Z`).getTime() + DAY);

  const leadFilter: Record<string, unknown> = { owner: { $in: userIds } };
  if (industry) leadFilter.industry = industry;

  const [logs, cohortRaw, openLeads, wonInRange] = await Promise.all([
    DailyLog.find({ user: { $in: userIds }, date: { $gte: from, $lte: to } }).lean(),
    Lead.find({ ...leadFilter, createdAt: { $gte: windowStart, $lte: windowEnd } }).lean(),
    Lead.find({ ...leadFilter, status: { $nin: CLOSED_STAGES } }).lean(),
    Lead.find({ ...leadFilter, status: "won", statusUpdatedAt: { $gte: windowStart, $lte: windowEnd } }).lean(),
  ]);

  const inRange = (d: Date) => {
    const k = dateKey(new Date(d), tz);
    return k >= from && k <= to;
  };
  const cohort = cohortRaw.filter((l) => inRange(l.createdAt));
  const days = daysInRange(from, to);

  /* ---- Outreach (daily logs) ---- */
  const logByKey = new Map(logs.map((l) => [`${l.user}|${l.date}`, l]));
  let sent = 0, accepted = 0, elapsedWorkdays = 0, logged = 0, flagged = 0, targetHit = 0;
  const flaggedDays: StatsDTO["flaggedDays"] = [];
  const perUserOutreach = new Map<string, { sent: number; accepted: number; workdays: number; logged: number; flagged: number }>();

  for (const u of users) {
    const id = String(u._id);
    const start = dateKey(new Date(u.createdAt), tz);
    const acc = { sent: 0, accepted: 0, workdays: 0, logged: 0, flagged: 0 };
    for (const d of days) {
      const log = logByKey.get(`${id}|${d}`);
      if (log) {
        acc.sent += log.requestsSent;
        acc.accepted += log.accepted;
      }
      if (!u.active) continue;
      const st = dayStatus(d, today, settings.workdays, start, log);
      if (st === "ok" || isFlagged(st)) {
        acc.workdays++;
        if (st === "ok") {
          acc.logged++;
          if (settings.dailyTarget > 0 && (log?.requestsSent ?? 0) >= settings.dailyTarget) targetHit++;
        } else {
          acc.flagged++;
          flaggedDays.push({ userId: id, name: u.name, date: d, reason: st as "missed" | "zero" });
        }
      }
    }
    sent += acc.sent;
    accepted += acc.accepted;
    elapsedWorkdays += acc.workdays;
    logged += acc.logged;
    flagged += acc.flagged;
    perUserOutreach.set(id, acc);
  }
  flaggedDays.sort((a, b) => (a.date < b.date ? 1 : -1));

  const series = days.map((d) => {
    let s = 0, a = 0;
    for (const u of users) {
      const log = logByKey.get(`${u._id}|${d}`);
      if (log) {
        s += log.requestsSent;
        a += log.accepted;
      }
    }
    return { date: d, sent: s, accepted: a, rate: pct(a, s) };
  });

  /* ---- Funnel (leads added in range) ---- */
  const reached = (list: ILead[], key: (typeof FUNNEL)[number]) => list.filter((l) => l.furthestStage >= stageRank(key)).length;
  const funnel = FUNNEL.map((key, i) => {
    const count = reached(cohort, key);
    const prev = i === 0 ? null : reached(cohort, FUNNEL[i - 1]);
    return { key, label: stageMeta(key).label, count, convFromPrev: prev === null ? null : pct(count, prev) };
  });
  const r = (k: (typeof FUNNEL)[number]) => reached(cohort, k);

  const now = Date.now();
  const staleList = openLeads.filter((l) => isStale(l, settings.staleDays, now));

  /* ---- Per user ---- */
  const perUser: StatsDTO["perUser"] = users
    .filter((u) => u.active || perUserOutreach.get(String(u._id))!.sent > 0 || cohort.some((l) => String(l.owner) === String(u._id)))
    .map((u) => {
      const id = String(u._id);
      const o = perUserOutreach.get(id)!;
      const mine = cohort.filter((l) => String(l.owner) === id);
      const messaged = reached(mine, "messaged");
      const interested = reached(mine, "interested");
      return {
        id,
        name: u.name,
        sent: o.sent,
        accepted: o.accepted,
        acceptanceRate: pct(o.accepted, o.sent),
        workdays: o.workdays,
        logged: o.logged,
        flagged: o.flagged,
        leads: mine.length,
        messaged,
        interested,
        interestedRate: pct(interested, messaged),
        meetings: reached(mine, "meeting_booked"),
        won: reached(mine, "won"),
        stale: staleList.filter((l) => String(l.owner) === id).length,
      };
    });

  /* ---- Per industry ---- */
  const industries = [...new Set(cohort.map((l) => l.industry || "Not set"))];
  const perIndustry: StatsDTO["perIndustry"] = industries
    .map((ind) => {
      const list = cohort.filter((l) => (l.industry || "Not set") === ind);
      const messaged = reached(list, "messaged");
      const replied = reached(list, "replied");
      const interested = reached(list, "interested");
      const meetings = reached(list, "meeting_booked");
      return {
        industry: ind,
        leads: list.length,
        messaged,
        replied,
        interested,
        meetings,
        won: reached(list, "won"),
        replyRate: pct(replied, messaged),
        interestedRate: pct(interested, messaged),
        bookingRate: pct(meetings, interested),
      };
    })
    .sort((a, b) => b.leads - a.leads);

  /* ---- Per opening message version ---- */
  const msgs = await messageMap();
  const msgKeys = [...new Set(cohort.map((l) => (l.openingMessage ? String(l.openingMessage) : "none")))];
  const perMessage: StatsDTO["perMessage"] = msgKeys
    .map((key) => {
      const list = cohort.filter((l) => (l.openingMessage ? String(l.openingMessage) : "none") === key);
      const info = key === "none" ? null : msgs.get(key);
      const messaged = reached(list, "messaged");
      const replied = reached(list, "replied");
      const interested = reached(list, "interested");
      const meetings = reached(list, "meeting_booked");
      return {
        id: key === "none" ? null : key,
        version: info?.version ?? (key === "none" ? "Not recorded" : "Deleted"),
        title: info?.title ?? "",
        archived: info?.archived ?? false,
        leads: list.length,
        messaged,
        replied,
        interested,
        meetings,
        won: reached(list, "won"),
        replyRate: pct(replied, messaged),
        interestedRate: pct(interested, messaged),
        bookingRate: pct(meetings, interested),
        meetingsPer100: messaged > 0 ? Math.round((meetings / messaged) * 1000) / 10 : null,
      };
    })
    // Best first: admitted-problem rate, then volume; "Not recorded" last.
    .sort((a, b) => (a.id === null ? 1 : b.id === null ? -1 : (b.interestedRate ?? -1) - (a.interestedRate ?? -1) || b.messaged - a.messaged));

  const body: StatsDTO = {
    range: { from, to, today },
    benchmarks: settings.benchmarks,
    outreach: {
      sent,
      accepted,
      acceptanceRate: pct(accepted, sent),
      workdays: elapsedWorkdays,
      daysLogged: logged,
      flaggedDays: flagged,
      avgSentPerWorkday: elapsedWorkdays > 0 ? Math.round((sent / elapsedWorkdays) * 10) / 10 : null,
      dailyTarget: settings.dailyTarget,
      targetHitRate: pct(targetHit, elapsedWorkdays),
    },
    funnel,
    rates: {
      acceptance: pct(accepted, sent),
      reply: pct(r("replied"), r("messaged")),
      interested: pct(r("interested"), r("messaged")),
      booking: pct(r("meeting_booked"), r("interested")),
      show: pct(r("meeting_done"), r("meeting_booked")),
      win: pct(r("won"), r("meeting_done")),
      meetingsPer100Requests: sent > 0 ? Math.round((r("meeting_booked") / sent) * 1000) / 10 : null,
    },
    pipeline: {
      open: openLeads.length,
      stale: staleList.length,
      openValue: openLeads.reduce((s, l) => s + (l.dealValue ?? 0), 0),
      wonValue: wonInRange.filter((l) => inRange(l.statusUpdatedAt)).reduce((s, l) => s + (l.dealValue ?? 0), 0),
    },
    series,
    perUser,
    perIndustry,
    perMessage,
    flaggedDays: flaggedDays.slice(0, 50),
    staleLeads: staleList
      .sort((a, b) => +new Date(a.statusUpdatedAt) - +new Date(b.statusUpdatedAt))
      .slice(0, 50)
      .map((l) => ({
        id: String(l._id),
        name: l.name,
        company: l.company,
        status: l.status,
        owner: nameOf.get(String(l.owner)) ?? "Unknown",
        days: Math.floor((now - +new Date(l.statusUpdatedAt)) / DAY),
      })),
  };
  return json(body);
}
