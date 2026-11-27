import { connectDB } from "@/lib/db";
import { Settings } from "@/lib/models";
import { err, forbidden, getAuthUser, getSettings, json, readJson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  return json({ settings: await getSettings() });
}

export async function PUT(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  if (me.role !== "admin") return forbidden();
  const body = await readJson(req);
  if (!body) return err("Invalid request");

  const update: Record<string, unknown> = {};
  if (typeof body.timezone === "string") {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: body.timezone });
      update.timezone = body.timezone;
    } catch {
      return err("Unknown timezone");
    }
  }
  if (Array.isArray(body.workdays)) {
    const days = [...new Set(body.workdays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
    if (days.length === 0) return err("Pick at least one workday");
    update.workdays = days;
  }
  const num = (v: unknown, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  if (body.staleDays !== undefined) {
    const n = num(body.staleDays, 1, 60);
    if (n === null) return err("Stale days must be between 1 and 60");
    update.staleDays = Math.floor(n);
  }
  if (body.dailyTarget !== undefined) {
    const n = num(body.dailyTarget, 0, 500);
    if (n === null) return err("Daily target must be between 0 and 500");
    update.dailyTarget = Math.floor(n);
  }
  if (Array.isArray(body.industries)) {
    update.industries = [...new Set(body.industries.map((s) => String(s).trim()).filter(Boolean))].slice(0, 30);
  }
  if (body.benchmarks && typeof body.benchmarks === "object") {
    const b = body.benchmarks as Record<string, unknown>;
    for (const k of ["acceptance", "interested", "booking"]) {
      if (b[k] !== undefined) {
        const n = num(b[k], 0, 100);
        if (n === null) return err("Benchmarks must be between 0 and 100");
        update[`benchmarks.${k}`] = n;
      }
    }
  }

  await connectDB();
  await getSettings(); // ensure doc exists
  await Settings.updateOne({ key: "global" }, { $set: update });
  return json({ settings: await getSettings() });
}
