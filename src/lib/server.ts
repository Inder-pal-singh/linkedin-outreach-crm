import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "./db";
import { Settings, User } from "./models";
import { SESSION_COOKIE, verifyToken, createToken, Session } from "./session";
import type { SettingsDTO } from "./types";

export type AuthUser = { id: string; name: string; email: string; role: "admin" | "member" };

/** Current signed-in, active user (checked against the DB), or null. */
export async function getAuthUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await verifyToken(token);
  if (!s) return null;
  await connectDB();
  const u = await User.findById(s.uid).lean();
  if (!u || !u.active) return null;
  return { id: String(u._id), name: u.name, email: u.email, role: u.role };
}

export async function setSessionCookie(res: NextResponse, s: Session) {
  res.cookies.set(SESSION_COOKIE, await createToken(s), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function err(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export const unauthorized = () => err("Not signed in", 401);
export const forbidden = () => err("You don't have permission to do that", 403);

export async function getSettings(): Promise<SettingsDTO> {
  await connectDB();
  const s = await Settings.findOneAndUpdate({ key: "global" }, { $setOnInsert: { key: "global" } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }).lean();
  return {
    timezone: s!.timezone,
    workdays: s!.workdays,
    staleDays: s!.staleDays,
    dailyTarget: s!.dailyTarget,
    industries: s!.industries,
    benchmarks: { acceptance: s!.benchmarks.acceptance, interested: s!.benchmarks.interested, booking: s!.benchmarks.booking },
  };
}

/** userId -> name, for every user (including deactivated ones, so old leads still show a name). */
export async function ownerNameMap(): Promise<Map<string, string>> {
  await connectDB();
  const users = await User.find({}, { name: 1 }).lean();
  return new Map(users.map((u) => [String(u._id), u.name]));
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export function str(v: unknown, max = 500): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

export function nonNegInt(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}
