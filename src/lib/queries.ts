"use client";

// All server data goes through TanStack Query: cached per key, shared between pages,
// refreshed in the background (window focus + polling) and updated optimistically on writes.
import { dehydrate, hydrate, keepPreviousData, QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./api";
import { addDays } from "./dates";
import type { StageKey } from "./stages";
import type { DayStatus, LeadDTO, OpeningMessageDTO, SettingsDTO, StatsDTO, UserDTO } from "./types";

/* ---------- Client ---------- */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000, // show cached data instantly; refetch quietly once it's 30s old
        gcTime: 24 * 60 * 60_000, // keep unused pages' data around (and in the saved copy) for a day
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      },
      mutations: { retry: false },
    },
  });
}

/* ---------- Keys ---------- */
export type StatsParams = { span?: string; from?: string; to?: string; userId?: string; industry?: string };

export const qk = {
  me: ["me"] as const,
  users: ["users"] as const,
  settings: ["settings"] as const,
  leads: ["leads"] as const,
  messages: ["messages"] as const,
  statsAll: ["stats"] as const,
  stats: (p: StatsParams) => ["stats", p] as const,
  dailyLogsAll: ["daily-logs"] as const,
  dailyLogs: (to: string | null) => ["daily-logs", to ?? "latest"] as const,
};

const POLL = 60_000; // background refresh while the tab is visible

/* ---------- Fetchers (also used for hover prefetch) ---------- */
export type Cell = { date: string; requestsSent: number | null; accepted: number | null; note?: string; status: DayStatus };
export type Grid = {
  from: string;
  to: string;
  today: string;
  days: string[];
  workdays: number[];
  dailyTarget: number;
  rows: { user: { id: string; name: string; active: boolean }; days: Cell[] }[];
};

export type Me = { id: string; name: string; email: string; role: "admin" | "member" };

export const fetchers = {
  me: (signal?: AbortSignal) => api<{ user: Me }>("/api/auth/me", { signal }).then((d) => d.user),
  users: (signal?: AbortSignal) => api<{ users: UserDTO[] }>("/api/users", { signal }).then((d) => d.users),
  settings: (signal?: AbortSignal) => api<{ settings: SettingsDTO }>("/api/settings", { signal }).then((d) => d.settings),
  leads: (signal?: AbortSignal) => api<{ leads: LeadDTO[] }>("/api/leads", { signal }).then((d) => d.leads),
  messages: (signal?: AbortSignal) => api<{ messages: OpeningMessageDTO[] }>("/api/opening-messages", { signal }).then((d) => d.messages),
  stats: (p: StatsParams, signal?: AbortSignal) => {
    const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]);
    return api<StatsDTO>(`/api/stats?${qs}`, { signal });
  },
  dailyLogs: (to: string | null, signal?: AbortSignal) =>
    api<Grid>(`/api/daily-logs${to ? `?to=${to}&from=${addDays(to, -13)}` : ""}`, { signal }),
};

/* ---------- Queries ---------- */
export function useMe() {
  // Re-checked on every app start and tab focus even with a saved copy, so a signed-out or
  // deactivated user is sent to /login right away (the API answers 401) instead of seeing cached data.
  return useQuery({ queryKey: qk.me, queryFn: ({ signal }) => fetchers.me(signal), staleTime: 0, refetchOnMount: "always" });
}

export function useUsers() {
  return useQuery({ queryKey: qk.users, queryFn: ({ signal }) => fetchers.users(signal), staleTime: 5 * 60_000 });
}

export function useSettingsQuery() {
  return useQuery({ queryKey: qk.settings, queryFn: ({ signal }) => fetchers.settings(signal), staleTime: 5 * 60_000 });
}

export function useLeads() {
  return useQuery({ queryKey: qk.leads, queryFn: ({ signal }) => fetchers.leads(signal), refetchInterval: POLL });
}

export function useMessages() {
  return useQuery({ queryKey: qk.messages, queryFn: ({ signal }) => fetchers.messages(signal), staleTime: 2 * 60_000 });
}

export function useStats(p: StatsParams) {
  return useQuery({
    queryKey: qk.stats(p),
    queryFn: ({ signal }) => fetchers.stats(p, signal),
    placeholderData: keepPreviousData, // keep the old numbers on screen while a new filter loads
    refetchInterval: POLL,
  });
}

export function useDailyLogs(to: string | null) {
  return useQuery({
    queryKey: qk.dailyLogs(to),
    queryFn: ({ signal }) => fetchers.dailyLogs(to, signal),
    placeholderData: keepPreviousData,
    refetchInterval: POLL,
  });
}

/* ---------- Mutations ---------- */
function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: readonly (readonly unknown[])[]) => Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

/** Drag-and-drop status change: the card moves instantly, rolls back if the server says no. */
export function useMoveLead() {
  const qc = useQueryClient();
  const mutationKey = ["move-lead"];
  return useMutation({
    mutationKey,
    mutationFn: ({ id, status }: { id: string; status: StageKey }) =>
      api<{ lead: LeadDTO }>(`/api/leads/${id}`, { method: "PATCH", body: { status } }).then((d) => d.lead),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: qk.leads }); // a background poll mustn't overwrite the optimistic move
      const before = qc.getQueryData<LeadDTO[]>(qk.leads)?.find((l) => l.id === id);
      qc.setQueryData<LeadDTO[]>(qk.leads, (cur) =>
        cur?.map((l) => (l.id === id ? { ...l, status, stale: false, daysInStatus: 0, statusUpdatedAt: new Date().toISOString() } : l))
      );
      return { before };
    },
    // Roll back only this card, so a second quick drag isn't undone by the first one failing.
    onError: (_e, { id }, ctx) => {
      if (ctx?.before) qc.setQueryData<LeadDTO[]>(qk.leads, (cur) => cur?.map((l) => (l.id === id ? ctx.before! : l)));
    },
    onSuccess: (lead) => qc.setQueryData<LeadDTO[]>(qk.leads, (cur) => cur?.map((l) => (l.id === lead.id ? lead : l))),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.statsAll });
      // Once the last in-flight move finishes, re-sync the board with the server.
      if (qc.isMutating({ mutationKey }) === 1) qc.invalidateQueries({ queryKey: qk.leads });
    },
  });
}

/** Create (no id) or update a lead; result is written straight into the cache. */
export function useSaveLead() {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: Record<string, unknown> }) =>
      (id
        ? api<{ lead: LeadDTO }>(`/api/leads/${id}`, { method: "PATCH", body })
        : api<{ lead: LeadDTO }>("/api/leads", { method: "POST", body })
      ).then((d) => d.lead),
    onSuccess: (lead) => {
      qc.setQueryData<LeadDTO[]>(qk.leads, (cur) =>
        !cur ? cur : cur.some((l) => l.id === lead.id) ? cur.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...cur]
      );
      invalidate(qk.statsAll, qk.messages); // message usage counts change too
    },
  });
}

export function useDeleteLead() {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api(`/api/leads/${id}`, { method: "DELETE" }).then(() => id),
    onSuccess: (id) => {
      qc.setQueryData<LeadDTO[]>(qk.leads, (cur) => cur?.filter((l) => l.id !== id));
      invalidate(qk.statsAll, qk.messages);
    },
  });
}

export function useSaveDailyLog() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { userId: string; date: string; requestsSent: string; accepted: string; note: string }) =>
      api("/api/daily-logs", { method: "PUT", body }),
    onSuccess: () => invalidate(qk.dailyLogsAll, qk.statsAll),
  });
}

/** Generic admin write that refreshes the given caches afterwards. */
export function useApiMutation<TVars>(request: (v: TVars) => Promise<unknown>, refresh: readonly (readonly unknown[])[]) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: request, onSuccess: () => invalidate(...refresh) });
}

/* ---------- Saved copy of the cache (instant reloads) ---------- */
// The last data you saw is kept in localStorage. On a reload or a fresh visit, pages render
// from it immediately and refresh in the background, like an offline app.
const STORE_KEY = "outreach-crm-cache";
const STORE_VERSION = 1; // bump when the shape of API data changes
const STORE_MAX_AGE = 7 * 24 * 60 * 60_000;

export function restoreCache(qc: QueryClient) {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { v: number; at: number; state: unknown };
    if (saved.v !== STORE_VERSION || Date.now() - saved.at > STORE_MAX_AGE) return localStorage.removeItem(STORE_KEY);
    hydrate(qc, saved.state as Parameters<typeof hydrate>[1]);
  } catch {
    // Storage blocked or corrupt: just start empty.
  }
}

/** Writes the cache to localStorage whenever data changes (throttled). Returns an unsubscribe. */
export function persistCache(qc: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    timer = null;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: STORE_VERSION, at: Date.now(), state: dehydrate(qc) }));
    } catch {
      // Quota or blocked storage: the app still works, reloads just aren't instant.
    }
  };
  const unsub = qc.getQueryCache().subscribe((e) => {
    if (e.type === "updated" && e.action.type === "success" && !timer) timer = setTimeout(save, 1000);
  });
  window.addEventListener("pagehide", save);
  return () => {
    unsub();
    window.removeEventListener("pagehide", save);
    if (timer) clearTimeout(timer);
  };
}

/** Called on login, logout and setup, so one person's data never shows for another. */
export function clearSavedCache() {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {}
}

/** Load every page's main data in the background, so the first visit to each page is instant too. */
export function warmCache(qc: QueryClient) {
  for (const href of ["/", "/leads", "/messages", "/activity"]) prefetchForPath(qc, href);
}

/* ---------- Prefetch (sidebar hover) ---------- */
export function prefetchForPath(qc: QueryClient, href: string) {
  const opts = { staleTime: 30_000 };
  if (href === "/") qc.prefetchQuery({ queryKey: qk.stats({ span: "30" }), queryFn: ({ signal }) => fetchers.stats({ span: "30" }, signal), ...opts });
  if (href === "/leads") qc.prefetchQuery({ queryKey: qk.leads, queryFn: ({ signal }) => fetchers.leads(signal), ...opts });
  if (href === "/leads" || href === "/messages") qc.prefetchQuery({ queryKey: qk.messages, queryFn: ({ signal }) => fetchers.messages(signal), ...opts });
  if (href === "/activity") qc.prefetchQuery({ queryKey: qk.dailyLogs(null), queryFn: ({ signal }) => fetchers.dailyLogs(null, signal), ...opts });
}
