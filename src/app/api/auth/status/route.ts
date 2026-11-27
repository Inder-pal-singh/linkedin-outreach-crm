import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { json } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  await connectDB();
  const count = await User.countDocuments();
  return json({ hasUsers: count > 0 });
}
