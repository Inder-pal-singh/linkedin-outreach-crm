import { getAuthUser, getSettings, json, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthUser();
  if (!user) return unauthorized();
  return json({ user, settings: await getSettings() });
}
