import { connectDB } from "@/lib/db";
import { OpeningMessage } from "@/lib/models";
import { escapeRx, toMessageDTO, usageCounts } from "@/lib/dto";
import { err, forbidden, getAuthUser, json, readJson, str, unauthorized } from "@/lib/server";
import { STARTER_TEMPLATES } from "@/lib/starterTemplates";

export const dynamic = "force-dynamic";

/** Everyone can read templates. Archived ones are included so old leads still resolve. */
export async function GET() {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  await connectDB();
  const [msgs, counts] = await Promise.all([OpeningMessage.find().sort({ archived: 1, industry: 1, version: 1 }).lean(), usageCounts()]);
  return json({ messages: msgs.map((m) => toMessageDTO(m, counts.get(String(m._id)) ?? 0)) });
}

/** Admin only. Body {starter: true} adds the playbook starter templates (skips versions that exist). */
export async function POST(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  if (me.role !== "admin") return forbidden();
  const body = await readJson(req);
  if (!body) return err("Invalid request");
  await connectDB();

  if (body.starter === true) {
    let added = 0;
    for (const t of STARTER_TEMPLATES) {
      if (await OpeningMessage.exists({ version: new RegExp(`^${escapeRx(t.version)}$`, "i") })) continue;
      await OpeningMessage.create({ ...t, createdBy: me.id, updatedBy: me.id });
      added++;
    }
    return json({ added }, 201);
  }

  const version = str(body.version, 30);
  const title = str(body.title, 120);
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 3000) : "";
  if (!version || !title || !text) return err("Version, title and message are all required");
  if (await OpeningMessage.exists({ version: new RegExp(`^${escapeRx(version)}$`, "i") })) return err(`Version "${version}" already exists`, 409);

  const m = await OpeningMessage.create({ version, title, body: text, industry: str(body.industry, 60) ?? "", createdBy: me.id, updatedBy: me.id });
  return json({ message: toMessageDTO(m.toObject()) }, 201);
}
