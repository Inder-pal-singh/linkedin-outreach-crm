import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { err, readJson, setSessionCookie, str } from "@/lib/server";

/** First-run only: creates the first admin account. Disabled once any user exists. */
export async function POST(req: Request) {
  await connectDB();
  if ((await User.countDocuments()) > 0) return err("Setup is already complete. Please sign in.", 409);

  const body = await readJson(req);
  const name = str(body?.name, 80);
  const email = str(body?.email, 120)?.toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";
  if (!name || !email || !/^\S+@\S+\.\S+$/.test(email)) return err("Enter a name and a valid email");
  if (password.length < 8) return err("Password must be at least 8 characters");

  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10), role: "admin" });
  const res = NextResponse.json({ ok: true });
  await setSessionCookie(res, { uid: String(user._id), role: "admin", name });
  return res;
}
