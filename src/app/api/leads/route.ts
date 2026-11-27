import { isValidObjectId, Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Lead, User } from "@/lib/models";
import { messageMap, toLeadDTO } from "@/lib/dto";
import { err, getAuthUser, getSettings, json, ownerNameMap, readJson, unauthorized } from "@/lib/server";
import { isStageKey, stageRank } from "@/lib/stages";
import { leadFieldsFromBody, openingMessageFromBody } from "@/lib/leadFields";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const url = new URL(req.url);
  const owner = url.searchParams.get("owner");
  const industry = url.searchParams.get("industry");
  const q = url.searchParams.get("q")?.trim();

  const filter: Record<string, unknown> = {};
  if (owner === "me") filter.owner = new Types.ObjectId(me.id);
  else if (owner && isValidObjectId(owner)) filter.owner = new Types.ObjectId(owner);
  if (industry) filter.industry = industry;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: rx }, { company: rx }, { email: rx }, { notes: rx }];
  }

  await connectDB();
  const [leads, names, settings, msgs] = await Promise.all([
    Lead.find(filter).sort({ statusUpdatedAt: -1 }).limit(2000).lean(),
    ownerNameMap(),
    getSettings(),
    messageMap(),
  ]);
  let dtos = leads.map((l) => toLeadDTO(l, names, settings.staleDays, msgs));
  if (url.searchParams.get("stale") === "1") dtos = dtos.filter((l) => l.stale);
  return json({ leads: dtos });
}

export async function POST(req: Request) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const body = await readJson(req);
  if (!body) return err("Invalid request");

  const fields = leadFieldsFromBody(body);
  if (!fields.name) return err("Lead name is required");

  const status = isStageKey(body.status) && body.status !== "lost" ? body.status : "new";
  let owner = me.id;
  if (me.role === "admin" && typeof body.owner === "string" && isValidObjectId(body.owner)) owner = body.owner;

  await connectDB();
  if (!(await User.exists({ _id: owner, active: true }))) return err("Owner not found");
  const om = await openingMessageFromBody(body);
  if (om.error) return err(om.error);
  const now = new Date();
  const lead = await Lead.create({
    ...fields,
    ...(om.value ? { openingMessage: om.value } : {}),
    status,
    furthestStage: stageRank(status),
    statusUpdatedAt: now,
    owner,
    createdBy: me.id,
    history: [{ to: status, at: now, by: me.id }],
  });
  const settings = await getSettings();
  return json({ lead: toLeadDTO(lead.toObject(), await ownerNameMap(), settings.staleDays, await messageMap()) }, 201);
}
