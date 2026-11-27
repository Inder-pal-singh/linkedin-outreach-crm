// Client-safe shapes returned by the API.
import type { StageKey } from "./stages";

export type Role = "admin" | "member";

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
}

export interface LeadDTO {
  id: string;
  name: string;
  company?: string;
  title?: string;
  industry?: string;
  region?: string;
  linkedinUrl?: string;
  email?: string;
  phone?: string;
  messageVersion?: string;
  openingMessage?: { id: string; version: string; title: string };
  dealValue?: number;
  nextStep?: string;
  notes?: string;
  lostReason?: string;
  meetingAt?: string;
  status: StageKey;
  statusUpdatedAt: string;
  owner: { id: string; name: string };
  stale: boolean;
  daysInStatus: number;
  history: { from?: StageKey; to: StageKey; at: string; by: string }[];
  createdAt: string;
}

export interface OpeningMessageDTO {
  id: string;
  version: string;
  title: string;
  industry?: string;
  body: string;
  variables: string[];
  archived: boolean;
  leadsCount: number;
  updatedAt: string;
}

export interface SettingsDTO {
  timezone: string;
  workdays: number[];
  staleDays: number;
  dailyTarget: number;
  industries: string[];
  benchmarks: { acceptance: number; interested: number; booking: number };
}

export interface DailyLogDTO {
  userId: string;
  date: string;
  requestsSent: number;
  accepted: number;
  note?: string;
}

export type DayStatus = "ok" | "missed" | "zero" | "pending" | "off" | "before";

export interface StatsDTO {
  range: { from: string; to: string; today: string };
  benchmarks: SettingsDTO["benchmarks"];
  outreach: {
    sent: number;
    accepted: number;
    acceptanceRate: number | null;
    workdays: number;
    daysLogged: number;
    flaggedDays: number;
    avgSentPerWorkday: number | null;
    dailyTarget: number;
    targetHitRate: number | null;
  };
  funnel: { key: StageKey; label: string; count: number; convFromPrev: number | null }[];
  rates: {
    acceptance: number | null;
    reply: number | null;
    interested: number | null;
    booking: number | null;
    show: number | null;
    win: number | null;
    meetingsPer100Requests: number | null;
  };
  pipeline: { open: number; stale: number; wonValue: number; openValue: number };
  series: { date: string; sent: number; accepted: number; rate: number | null }[];
  perUser: {
    id: string;
    name: string;
    sent: number;
    accepted: number;
    acceptanceRate: number | null;
    workdays: number;
    logged: number;
    flagged: number;
    leads: number;
    messaged: number;
    interested: number;
    interestedRate: number | null;
    meetings: number;
    won: number;
    stale: number;
  }[];
  perIndustry: {
    industry: string;
    leads: number;
    messaged: number;
    replied: number;
    interested: number;
    meetings: number;
    won: number;
    replyRate: number | null;
    interestedRate: number | null;
    bookingRate: number | null;
  }[];
  perMessage: {
    id: string | null; // null = no opening message recorded
    version: string;
    title: string;
    archived: boolean;
    leads: number;
    messaged: number;
    replied: number;
    interested: number;
    meetings: number;
    won: number;
    replyRate: number | null;
    interestedRate: number | null;
    bookingRate: number | null;
    meetingsPer100: number | null;
  }[];
  flaggedDays: { userId: string; name: string; date: string; reason: "missed" | "zero" }[];
  staleLeads: { id: string; name: string; company?: string; status: StageKey; owner: string; days: number }[];
}
