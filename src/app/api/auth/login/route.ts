import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { err, readJson, setSessionCookie, str } from "@/lib/server";

export async function POST(req: Request) {
  const body = await readJson(req);
  const email = str(body?.email, 120)?.toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return err("Enter your email and password");

  await connectDB();
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return err("Wrong email or password", 401);
  if (!user.active) return err("This account has been deactivated. Ask your admin.", 403);

  const res = NextResponse.json({ ok: true });
  await setSessionCookie(res, { uid: String(user._id), role: user.role, name: user.name });
  return res;
}
