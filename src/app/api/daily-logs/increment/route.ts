import { connectDB } from "@/lib/db";
import { DailyLog } from "@/lib/models";
import { addDays, dateKey, isDateKey } from "@/lib/dates";
import { err, getAuthUser, getSettings, json, readJson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

/** How far back a queued (offline) count from the extension may still land. */
const MAX_BACKFILL_DAYS = 7;

/**
 * Used by the LinkedIn Connect Counter extension. Without a date, returns the
 * signed-in user's numbers for today plus the team timezone and target.
 */
export async function GET() {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const settings = await getSettings();
  const today = dateKey(new Date(), settings.timezone);
  await connectDB();
  const log = await DailyLog.findOne({ user: me.id, date: today }).lean();
  return json({
    user: { id: me.id, name: me.name },
    date: today,
    requestsSent: log?.requestsSent ?? 0,
    timezone: settings.timezone,
    dailyTarget: settings.dailyTarget,
  });
}

/**
 * Add `delta` connection requests to the signed-in user's log for `date`
 * (default: today in the team timezone). Unlike PUT /api/daily-logs this adds
 * to what's there, so it never overwrites numbers typed in by hand.
 */
export async function POST(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const body = await readJson(req);
  if (!body) return err("Invalid request");

  const delta = typeof body.delta === "number" && Number.isInteger(body.delta) ? body.delta : null;
  if (delta === null || delta === 0 || delta < -100 || delta > 200) return err("delta must be a whole number between -100 and 200");

  const settings = await getSettings();
  const today = dateKey(new Date(), settings.timezone);
  const date = body.date === undefined ? today : body.date;
  if (!isDateKey(date)) return err("Pick a valid date");
  if (date > today) return err("You can't log a future day");
  if (date < addDays(today, -MAX_BACKFILL_DAYS)) return err("That day is too old to update automatically");

  await connectDB();
  let log;
  if (delta > 0) {
    log = await DailyLog.findOneAndUpdate(
      { user: me.id, date },
      { $inc: { requestsSent: delta }, $set: { updatedBy: me.id }, $setOnInsert: { accepted: 0 } },
      { upsert: true, returnDocument: "after", runValidators: true }
    ).lean();
  } else {
    // Undo: never take the count below 0.
    log = await DailyLog.findOneAndUpdate(
      { user: me.id, date },
      [{ $set: { requestsSent: { $max: [0, { $add: ["$requestsSent", delta] }] }, updatedBy: me.id } }],
      { returnDocument: "after", updatePipeline: true }
    ).lean();
  }

  return json({
    date,
    today,
    requestsSent: log?.requestsSent ?? 0,
    timezone: settings.timezone,
    dailyTarget: settings.dailyTarget,
  });
}
