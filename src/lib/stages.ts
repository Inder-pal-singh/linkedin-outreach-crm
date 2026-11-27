// Shared between server and client. Order matters: it is the sales funnel.
export const STAGES = [
  { key: "new", label: "New connection", hint: "Request accepted, no message yet", color: "#64748b" },
  { key: "messaged", label: "First message sent", hint: "Doctor–patient opener sent", color: "#0ea5e9" },
  { key: "replied", label: "Replied", hint: "Any reply received", color: "#8b5cf6" },
  { key: "interested", label: "Admitted problem", hint: "Said they face the challenge", color: "#E86521" },
  { key: "meeting_booked", label: "Meeting booked", hint: "Date and time agreed", color: "#f59e0b" },
  { key: "meeting_done", label: "Meeting done", hint: "Call happened", color: "#14b8a6" },
  { key: "won", label: "Won", hint: "Became a client", color: "#16a34a" },
  { key: "lost", label: "Lost", hint: "Not a fit / said no", color: "#9ca3af" },
] as const;

export type StageKey = (typeof STAGES)[number]["key"];

export const STAGE_KEYS = STAGES.map((s) => s.key) as StageKey[];

/** Funnel order without "lost". Index = rank. */
export const FUNNEL: StageKey[] = ["new", "messaged", "replied", "interested", "meeting_booked", "meeting_done", "won"];

export const CLOSED_STAGES: StageKey[] = ["won", "lost"];

export function stageRank(key: StageKey): number {
  return FUNNEL.indexOf(key);
}

export function stageMeta(key: string) {
  return STAGES.find((s) => s.key === key) ?? STAGES[0];
}

export function isStageKey(v: unknown): v is StageKey {
  return typeof v === "string" && (STAGE_KEYS as string[]).includes(v);
}
