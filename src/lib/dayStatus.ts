import { weekday } from "./dates";
import type { DayStatus } from "./types";

/**
 * Status of one person's outreach day.
 * - before:  before they joined, or in the future
 * - off:     not a workday and nothing logged
 * - pending: today, not logged yet (not flagged until the day is over)
 * - missed:  past workday with no entry  → flagged
 * - zero:    past workday logged with 0 requests sent → flagged
 * - ok:      requests sent
 */
export function dayStatus(
  date: string,
  today: string,
  workdays: number[],
  userStart: string,
  log?: { requestsSent: number } | null
): DayStatus {
  if (date < userStart || date > today) return "before";
  const sent = log?.requestsSent ?? 0;
  if (sent > 0) return "ok";
  if (!workdays.includes(weekday(date))) return "off";
  if (date === today) return "pending";
  return log ? "zero" : "missed";
}

export const isFlagged = (s: DayStatus) => s === "missed" || s === "zero";
