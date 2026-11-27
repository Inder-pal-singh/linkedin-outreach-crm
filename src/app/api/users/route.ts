import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { toUserDTO } from "@/lib/dto";
import { err, forbidden, getAuthUser, json, readJson, str, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const users = await User.find().sort({ createdAt: 1 }).lean();
  return json({ users: users.map(toUserDTO) });
}

/** Admin: add a team member. */
export async function POST(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  if (me.role !== "admin") return forbidden();

  const body = await readJson(req);
  const name = str(body?.name, 80);
  const email = str(body?.email, 120)?.toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";
  const role = body?.role === "admin" ? "admin" : "member";
  if (!name || !email || !/^\S+@\S+\.\S+$/.test(email)) return err("Enter a name and a valid email");
  if (password.length < 8) return err("Password must be at least 8 characters");

  await connectDB();
  if (await User.exists({ email })) return err("Someone with that email already exists", 409);
  const user = await User.create({ name, email, role, passwordHash: await bcrypt.hash(password, 10) });
  return json({ user: toUserDTO(user.toObject()) }, 201);
}
