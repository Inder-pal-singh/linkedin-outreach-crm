import "server-only";
import { connectDB } from "./db";
import { Lead, OpeningMessage, type IUser, type ILead, type IOpeningMessage } from "./models";
import type { LeadDTO, OpeningMessageDTO, UserDTO } from "./types";
import { CLOSED_STAGES } from "./stages";
import { extractVariables } from "./templates";

const DAY = 86_400_000;

export type MessageInfo = { id: string; version: string; title: string; archived: boolean };

/** templateId -> short info, for every opening message (archived included). */
export async function messageMap(): Promise<Map<string, MessageInfo>> {
  await connectDB();
  const all = await OpeningMessage.find({}, { version: 1, title: 1, archived: 1 }).lean();
  return new Map(all.map((m) => [String(m._id), { id: String(m._id), version: m.version, title: m.title, archived: m.archived }]));
}

export const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** templateId -> number of leads that used it. */
export async function usageCounts(): Promise<Map<string, number>> {
  await connectDB();
  const rows = await Lead.aggregate<{ _id: unknown; n: number }>([
    { $match: { openingMessage: { $ne: null } } },
    { $group: { _id: "$openingMessage", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

export function toMessageDTO(m: IOpeningMessage, leadsCount = 0): OpeningMessageDTO {
  return {
    id: String(m._id),
    version: m.version,
    title: m.title,
    industry: m.industry,
    body: m.body,
    variables: extractVariables(m.body),
    archived: m.archived,
    leadsCount,
    updatedAt: new Date(m.updatedAt).toISOString(),
  };
}

export function toUserDTO(u: IUser): UserDTO {
  return { id: String(u._id), name: u.name, email: u.email, role: u.role, active: u.active, createdAt: new Date(u.createdAt).toISOString() };
}

export function isStale(lead: Pick<ILead, "status" | "statusUpdatedAt">, staleDays: number, now = Date.now()): boolean {
  if (CLOSED_STAGES.includes(lead.status)) return false;
  return now - new Date(lead.statusUpdatedAt).getTime() > staleDays * DAY;
}

export function toLeadDTO(l: ILead, ownerNames: Map<string, string>, staleDays: number, messages?: Map<string, MessageInfo>): LeadDTO {
  const ownerId = String(l.owner);
  const now = Date.now();
  const msg = l.openingMessage ? messages?.get(String(l.openingMessage)) : undefined;
  return {
    id: String(l._id),
    name: l.name,
    company: l.company,
    title: l.title,
    industry: l.industry,
    region: l.region,
    linkedinUrl: l.linkedinUrl,
    email: l.email,
    phone: l.phone,
    messageVersion: l.messageVersion,
    openingMessage: msg ? { id: msg.id, version: msg.version, title: msg.title } : undefined,
    dealValue: l.dealValue,
    nextStep: l.nextStep,
    notes: l.notes,
    lostReason: l.lostReason,
    meetingAt: l.meetingAt ? new Date(l.meetingAt).toISOString() : undefined,
    status: l.status,
    statusUpdatedAt: new Date(l.statusUpdatedAt).toISOString(),
    owner: { id: ownerId, name: ownerNames.get(ownerId) ?? "Unknown" },
    stale: isStale(l, staleDays, now),
    daysInStatus: Math.floor((now - new Date(l.statusUpdatedAt).getTime()) / DAY),
    history: (l.history ?? []).map((h) => ({ from: h.from, to: h.to, at: new Date(h.at).toISOString(), by: ownerNames.get(String(h.by)) ?? "Unknown" })),
    createdAt: new Date(l.createdAt).toISOString(),
  };
}
