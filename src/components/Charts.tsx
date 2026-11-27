"use client";

import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtShort } from "@/lib/dates";

// Validated categorical pair (light surface): sent = blue, accepted = brand orange.
export const SERIES = { sent: "#3a7bbf", accepted: "#e86521" };
const AXIS = { fontSize: 11, fill: "#57514f" };
const GRID = "#eeeae6";

type Point = { date: string; sent: number; accepted: number; rate: number | null };

function TipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-md">
      <div className="mb-1 font-semibold">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          {r.color && <span className="h-2 w-2 rounded-sm" style={{ background: r.color }} />}
          <span className="text-ink-soft">{r.label}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function OutreachBars({ data }: { data: Point[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} barGap={2} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="date" tickFormatter={fmtShort} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={16} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip
          cursor={{ fill: "rgba(42,39,38,0.05)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as Point;
            return (
              <TipBox
                title={fmtShort(p.date)}
                rows={[
                  { label: "Requests sent", value: String(p.sent), color: SERIES.sent },
                  { label: "Accepted", value: String(p.accepted), color: SERIES.accepted },
                  { label: "Acceptance", value: p.rate === null ? "–" : `${p.rate}%` },
                ]}
              />
            );
          }}
        />
        <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: "#57514f" }} />
        <Bar dataKey="sent" name="Requests sent" fill={SERIES.sent} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="accepted" name="Accepted" fill={SERIES.accepted} radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RateLine({ data, benchmark }: { data: Point[]; benchmark: number }) {
  const max = Math.max(benchmark * 1.5, ...data.map((d) => d.rate ?? 0), 10);
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="date" tickFormatter={fmtShort} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={16} />
        <YAxis domain={[0, Math.ceil(max / 10) * 10]} tickFormatter={(v) => `${v}%`} tick={AXIS} tickLine={false} axisLine={false} />
        <ReferenceLine
          y={benchmark}
          stroke="#57514f"
          strokeDasharray="4 4"
          label={{ value: `Benchmark ${benchmark}%`, position: "insideTopRight", fontSize: 11, fill: "#57514f" }}
        />
        <Tooltip
          cursor={{ stroke: "#57514f", strokeDasharray: "3 3" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as Point;
            return <TipBox title={fmtShort(p.date)} rows={[{ label: "Acceptance", value: p.rate === null ? "No requests" : `${p.rate}%` }, { label: "Sent / accepted", value: `${p.sent} / ${p.accepted}` }]} />;
          }}
        />
        <Line type="monotone" dataKey="rate" stroke={SERIES.accepted} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "#fff", fill: SERIES.accepted }} activeDot={{ r: 5 }} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}
