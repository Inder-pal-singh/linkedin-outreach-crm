import "server-only";
import { isValidObjectId } from "mongoose";
import { OpeningMessage } from "./models";
import { str } from "./server";

/**
 * Resolves body.openingMessage: undefined = not sent, null = clear it, string = template id.
 * Returns an error message if the id doesn't match a template.
 */
export async function openingMessageFromBody(body: Record<string, unknown>): Promise<{ value?: string | null; error?: string }> {
  if (!("openingMessage" in body)) return {};
  const v = body.openingMessage;
  if (v === null || v === "") return { value: null };
  if (typeof v !== "string" || !isValidObjectId(v) || !(await OpeningMessage.exists({ _id: v }))) {
    return { error: "That opening message version doesn't exist" };
  }
  return { value: v };
}

/** Picks and cleans editable lead fields from a request body. Empty strings clear a field. */
export function leadFieldsFromBody(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  const text: [string, number][] = [
    ["name", 120], ["company", 120], ["title", 120], ["industry", 60], ["region", 60],
    ["linkedinUrl", 300], ["email", 120], ["phone", 40], ["messageVersion", 20],
    ["nextStep", 300], ["notes", 5000], ["lostReason", 300],
  ];
  for (const [k, max] of text) {
    if (k in body) out[k] = str(body[k], max) ?? "";
  }
  if ("dealValue" in body) {
    const n = body.dealValue === "" || body.dealValue == null ? null : Number(body.dealValue);
    out.dealValue = n != null && Number.isFinite(n) && n >= 0 ? n : undefined;
  }
  if ("meetingAt" in body) {
    const d = typeof body.meetingAt === "string" && body.meetingAt ? new Date(body.meetingAt) : null;
    out.meetingAt = d && !Number.isNaN(d.getTime()) ? d : undefined;
  }
  return out as { name?: string } & Record<string, unknown>;
}
