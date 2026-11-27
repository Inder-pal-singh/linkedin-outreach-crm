import { isValidObjectId, Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Lead, User } from "@/lib/models";
import { messageMap, toLeadDTO } from "@/lib/dto";
import { err, forbidden, getAuthUser, getSettings, json, ownerNameMap as names, readJson, unauthorized } from "@/lib/server";
import { isStageKey, stageRank } from "@/lib/stages";
import { leadFieldsFromBody, openingMessageFromBody } from "@/lib/leadFields";

type Ctx = { params: Promise<{ id: string }> };

async function load(ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return null;
  await connectDB();
  return Lead.findById(id);
}

export async function GET(_req: Request, ctx: Ctx) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const lead = await load(ctx);
  if (!lead) return err("Lead not found", 404);
  const settings = await getSettings();
  return json({ lead: toLeadDTO(lead.toObject(), await names(), settings.staleDays, await messageMap()) });
}

/** Owner or admin can edit. Changing status records history and resets the stale clock. */
export async function PATCH(req: Request, ctx: Ctx) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const lead = await load(ctx);
  if (!lead) return err("Lead not found", 404);
  if (me.role !== "admin" && String(lead.owner) !== me.id) return forbidden();

  const body = await readJson(req);
  if (!body) return err("Invalid request");

  const fields = leadFieldsFromBody(body);
  if ("name" in fields && !fields.name) return err("Lead name can't be empty");
  lead.set(fields);

  const om = await openingMessageFromBody(body);
  if (om.error) return err(om.error);
  if (om.value === null) lead.set("openingMessage", undefined);
  else if (om.value) lead.set("openingMessage", om.value);

  if (me.role === "admin" && typeof body.owner === "string" && body.owner !== String(lead.owner)) {
    if (!isValidObjectId(body.owner) || !(await User.exists({ _id: body.owner, active: true }))) return err("Owner not found");
    lead.set("owner", body.owner);
  }

  if (body.status !== undefined) {
    if (!isStageKey(body.status)) return err("Unknown status");
    if (body.status !== lead.status) {
      const now = new Date();
      lead.history.push({ from: lead.status, to: body.status, at: now, by: new Types.ObjectId(me.id) });
      // Furthest stage follows the current stage, except "lost" keeps where the lead got to.
      if (body.status !== "lost") lead.furthestStage = stageRank(body.status);
      lead.status = body.status;
      lead.statusUpdatedAt = now;
    }
  }

  await lead.save();
  const settings = await getSettings();
  return json({ lead: toLeadDTO(lead.toObject(), await names(), settings.staleDays, await messageMap()) });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const me = await getAuthUser();
  if (!me) return unauthorized();
  const lead = await load(ctx);
  if (!lead) return err("Lead not found", 404);
  if (me.role !== "admin" && String(lead.owner) !== me.id) return forbidden();
  await lead.deleteOne();
  return json({ ok: true });
}
