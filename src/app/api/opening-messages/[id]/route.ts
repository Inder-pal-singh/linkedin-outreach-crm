import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Lead, OpeningMessage } from "@/lib/models";
import { escapeRx, toMessageDTO, usageCounts } from "@/lib/dto";
import { err, forbidden, getAuthUser, json, readJson, str, unauthorized } from "@/lib/server";

type Ctx = { params: Promise<{ id: string }> };

async function adminAndTemplate(ctx: Ctx) {
  const me = await getAuthUser();
  if (!me) return { error: unauthorized() };
  if (me.role !== "admin") return { error: forbidden() };
  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return { error: err("Template not found", 404) };
  await connectDB();
  const m = await OpeningMessage.findById(id);
  if (!m) return { error: err("Template not found", 404) };
  return { me, m };
}

/** Admin only: edit text/title/version/industry, or archive/unarchive. */
export async function PATCH(req: Request, ctx: Ctx) {
  const r = await adminAndTemplate(ctx);
  if ("error" in r) return r.error;
  const { me, m } = r;
  const body = await readJson(req);
  if (!body) return err("Invalid request");

  if (body.version !== undefined) {
    const version = str(body.version, 30);
    if (!version) return err("Version can't be empty");
    const clash = await OpeningMessage.exists({ _id: { $ne: m._id }, version: new RegExp(`^${escapeRx(version)}$`, "i") });
    if (clash) return err(`Version "${version}" already exists`, 409);
    m.version = version;
  }
  if (body.title !== undefined) {
    const title = str(body.title, 120);
    if (!title) return err("Title can't be empty");
    m.title = title;
  }
  if (body.body !== undefined) {
    const text = typeof body.body === "string" ? body.body.trim().slice(0, 3000) : "";
    if (!text) return err("Message can't be empty");
    m.body = text;
  }
  if (body.industry !== undefined) m.industry = str(body.industry, 60) ?? "";
  if (typeof body.archived === "boolean") m.archived = body.archived;
  m.updatedBy = me.id as unknown as typeof m.updatedBy;

  await m.save();
  const counts = await usageCounts();
  return json({ message: toMessageDTO(m.toObject(), counts.get(String(m._id)) ?? 0) });
}

/** Admin only. Templates already used on leads can't be deleted (stats depend on them) — archive instead. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const r = await adminAndTemplate(ctx);
  if ("error" in r) return r.error;
  const used = await Lead.countDocuments({ openingMessage: r.m._id });
  if (used > 0) return err(`This version is recorded on ${used} lead${used > 1 ? "s" : ""}, so deleting it would break the stats. Archive it instead.`, 409);
  await r.m.deleteOne();
  return json({ ok: true });
}
