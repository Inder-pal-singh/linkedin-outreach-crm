import { Schema, model, models, Model, Types } from "mongoose";
import { STAGE_KEYS, StageKey } from "./stages";

/* ---------- User ---------- */
export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: "admin" | "member";
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["admin", "member"], default: "member" },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const User: Model<IUser> = (models.User as Model<IUser>) || model<IUser>("User", UserSchema);

/* ---------- Lead ---------- */
export interface IHistory {
  from?: StageKey;
  to: StageKey;
  at: Date;
  by: Types.ObjectId;
}

export interface ILead {
  _id: Types.ObjectId;
  name: string;
  company?: string;
  title?: string;
  industry?: string;
  region?: string;
  linkedinUrl?: string;
  email?: string;
  phone?: string;
  messageVersion?: string; // legacy free-text version, superseded by openingMessage
  openingMessage?: Types.ObjectId;
  dealValue?: number;
  nextStep?: string;
  notes?: string;
  lostReason?: string;
  meetingAt?: Date;
  status: StageKey;
  /** Rank of the furthest funnel stage reached (kept when a lead is marked lost). */
  furthestStage: number;
  statusUpdatedAt: Date;
  owner: Types.ObjectId;
  createdBy: Types.ObjectId;
  history: IHistory[];
  createdAt: Date;
  updatedAt: Date;
}

const HistorySchema = new Schema<IHistory>(
  {
    from: { type: String, enum: STAGE_KEYS },
    to: { type: String, enum: STAGE_KEYS, required: true },
    at: { type: Date, required: true },
    by: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { _id: false }
);

const LeadSchema = new Schema<ILead>(
  {
    name: { type: String, required: true, trim: true },
    company: { type: String, trim: true },
    title: { type: String, trim: true },
    industry: { type: String, trim: true },
    region: { type: String, trim: true },
    linkedinUrl: { type: String, trim: true },
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    messageVersion: { type: String, trim: true },
    openingMessage: { type: Schema.Types.ObjectId, ref: "OpeningMessage", index: true },
    dealValue: { type: Number, min: 0 },
    nextStep: { type: String, trim: true },
    notes: { type: String },
    lostReason: { type: String, trim: true },
    meetingAt: { type: Date },
    status: { type: String, enum: STAGE_KEYS, default: "new", index: true },
    furthestStage: { type: Number, default: 0 },
    statusUpdatedAt: { type: Date, default: () => new Date(), index: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    history: { type: [HistorySchema], default: [] },
  },
  { timestamps: true }
);

export const Lead: Model<ILead> = (models.Lead as Model<ILead>) || model<ILead>("Lead", LeadSchema);

/* ---------- Daily outreach log ---------- */
export interface IDailyLog {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  date: string; // YYYY-MM-DD in team timezone
  requestsSent: number;
  accepted: number;
  note?: string;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DailyLogSchema = new Schema<IDailyLog>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true },
    requestsSent: { type: Number, required: true, min: 0, default: 0 },
    accepted: { type: Number, required: true, min: 0, default: 0 },
    note: { type: String, trim: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);
DailyLogSchema.index({ user: 1, date: 1 }, { unique: true });

export const DailyLog: Model<IDailyLog> =
  (models.DailyLog as Model<IDailyLog>) || model<IDailyLog>("DailyLog", DailyLogSchema);

/* ---------- Opening message templates ---------- */
export interface IOpeningMessage {
  _id: Types.ObjectId;
  version: string; // unique short code, e.g. "RE-V1"
  title: string;
  industry?: string;
  body: string; // may contain {{Variable name}} placeholders
  archived: boolean;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const OpeningMessageSchema = new Schema<IOpeningMessage>(
  {
    version: { type: String, required: true, trim: true, unique: true },
    title: { type: String, required: true, trim: true },
    industry: { type: String, trim: true },
    body: { type: String, required: true },
    archived: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const OpeningMessage: Model<IOpeningMessage> =
  (models.OpeningMessage as Model<IOpeningMessage>) || model<IOpeningMessage>("OpeningMessage", OpeningMessageSchema);

/* ---------- Settings (single document) ---------- */
export interface ISettings {
  _id: Types.ObjectId;
  key: string;
  timezone: string;
  workdays: number[]; // 0=Sun..6=Sat
  staleDays: number;
  dailyTarget: number;
  industries: string[];
  benchmarks: { acceptance: number; interested: number; booking: number };
}

const SettingsSchema = new Schema<ISettings>({
  key: { type: String, required: true, unique: true, default: "global" },
  timezone: { type: String, default: "Asia/Kolkata" },
  workdays: { type: [Number], default: [1, 2, 3, 4, 5] },
  staleDays: { type: Number, default: 2, min: 1 },
  dailyTarget: { type: Number, default: 25, min: 0 },
  industries: { type: [String], default: ["E-commerce", "Real estate", "Logistics"] },
  benchmarks: {
    acceptance: { type: Number, default: 20 },
    interested: { type: Number, default: 13 },
    booking: { type: Number, default: 50 },
  },
});

export const Settings: Model<ISettings> =
  (models.Settings as Model<ISettings>) || model<ISettings>("Settings", SettingsSchema);
