import bcrypt from "bcryptjs";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { err, forbidden, getAuthUser, json, readJson, str, unauthorized } from "@/lib/server";
import { toUserDTO } from "@/lib/dto";

/** Admin: edit name/role/active or reset password. Anyone: change their own name/password. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const { id } = await params;
  if (!isValidObjectId(id)) return err("Invalid user", 404);
  const isSelf = id === me.id;
  if (me.role !== "admin" && !isSelf) return forbidden();

  await connectDB();
  const user = await User.findById(id);
  if (!user) return err("User not found", 404);

  const body = (await readJson(req)) ?? {};
  const name = str(body.name, 80);
  if (name) user.name = name;

  if (typeof body.password === "string" && body.password) {
    if (body.password.length < 8) return err("Password must be at least 8 characters");
    user.passwordHash = await bcrypt.hash(body.password, 10);
  }

  if (me.role === "admin") {
    const demoting = body.role === "member" && user.role === "admin";
    const deactivating = body.active === false && user.active;
    if ((demoting || deactivating) && user.role === "admin") {
      const otherAdmins = await User.countDocuments({ role: "admin", active: true, _id: { $ne: user._id } });
      if (otherAdmins === 0) return err("You need at least one active admin");
    }
    if (body.role === "admin" || body.role === "member") user.role = body.role;
    if (typeof body.active === "boolean") user.active = body.active;
  }

  await user.save();
  return json({ user: toUserDTO(user.toObject()) });
}
