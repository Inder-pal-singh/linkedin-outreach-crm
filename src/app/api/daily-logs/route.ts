import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { DailyLog, User } from "@/lib/models";
import { addDays, dateKey, daysInRange, isDateKey } from "@/lib/dates";
import { dayStatus } from "@/lib/dayStatus";
import { err, forbidden, getAuthUser, getSettings, json, nonNegInt, readJson, str, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Team grid: every user's log for each day in the range, with flag status. */
export async function GET(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const settings = await getSettings();
  const today = dateKey(new Date(), settings.timezone);
  const url = new URL(req.url);
  const to = isDateKey(url.searchParams.get("to")) ? url.searchParams.get("to")! : today;
  let from = isDateKey(url.searchParams.get("from")) ? url.searchParams.get("from")! : addDays(to, -13);
  if (from > to) from = to;
  if (daysInRange(from, to).length > 120) from = addDays(to, -119);

  await connectDB();
  const [users, logs] = await Promise.all([
    User.find({}).sort({ createdAt: 1 }).lean(),
    DailyLog.find({ date: { $gte: from, $lte: to } }).lean(),
  ]);
  const byKey = new Map(logs.map((l) => [`${l.user}|${l.date}`, l]));
  const days = daysInRange(from, to);
  const loggedUserIds = new Set(logs.map((l) => String(l.user)));

  const rows = users
    .filter((u) => u.active || loggedUserIds.has(String(u._id)))
    .map((u) => {
      const id = String(u._id);
      const start = dateKey(new Date(u.createdAt), settings.timezone);
      return {
        user: { id, name: u.name, active: u.active },
        days: days.map((d) => {
          const log = byKey.get(`${id}|${d}`);
          return {
            date: d,
            requestsSent: log?.requestsSent ?? null,
            accepted: log?.accepted ?? null,
            note: log?.note,
            status: u.active ? dayStatus(d, today, settings.workdays, start, log) : log ? "ok" : "before",
          };
        }),
      };
    });

  return json({ from, to, today, days, workdays: settings.workdays, dailyTarget: settings.dailyTarget, rows });
}

/** Upsert one day's numbers. Members log for themselves; admins can log for anyone. */
export async function PUT(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const body = await readJson(req);
  if (!body) return err("Invalid request");

  const userId = typeof body.userId === "string" && body.userId ? body.userId : me.id;
  if (userId !== me.id && me.role !== "admin") return forbidden();
  if (!isValidObjectId(userId)) return err("Unknown team member");

  const settings = await getSettings();
  const today = dateKey(new Date(), settings.timezone);
  const date = body.date;
  if (!isDateKey(date)) return err("Pick a valid date");
  if (date > today) return err("You can't log a future day");

  const requestsSent = nonNegInt(body.requestsSent);
  const accepted = nonNegInt(body.accepted);
  if (requestsSent === null || accepted === null) return err("Enter whole numbers of 0 or more");
  if (requestsSent > 1000 || accepted > 1000) return err("That number looks too high for one day");

  await connectDB();
  if (!(await User.exists({ _id: userId }))) return err("Unknown team member");
  const log = await DailyLog.findOneAndUpdate(
    { user: userId, date },
    { $set: { requestsSent, accepted, note: str(body.note, 300) ?? "", updatedBy: me.id } },
    { upsert: true, returnDocument: "after", runValidators: true }
  ).lean();
  return json({ log: { userId, date: log!.date, requestsSent: log!.requestsSent, accepted: log!.accepted, note: log!.note } });
}
