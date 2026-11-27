"use client";

import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { makeQueryClient, persistCache, qk, restoreCache, useMe, useSettingsQuery, useUsers, warmCache, type Me } from "@/lib/queries";
import type { SettingsDTO, UserDTO } from "@/lib/types";

type Ctx = {
  me: Me;
  isAdmin: boolean;
  settings: SettingsDTO;
  users: UserDTO[];
  activeUsers: UserDTO[];
  refreshUsers: () => Promise<void>;
  refreshSettings: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

const noopSubscribe = () => () => {};
/** false on the server and during hydration, true in the browser afterwards. */
const useInBrowser = () => useSyncExternalStore(noopSubscribe, () => true, () => false);

export function AppProvider({ children }: { children: React.ReactNode }) {
  // One client per browser tab, filled from the saved copy before anything renders.
  const [client] = useState(() => {
    const qc = makeQueryClient();
    if (typeof window !== "undefined") restoreCache(qc);
    return qc;
  });
  useEffect(() => persistCache(client), [client]);

  return (
    <QueryClientProvider client={client}>
      <AppState>{children}</AppState>
    </QueryClientProvider>
  );
}

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Image src={BRAND.logo} alt={BRAND.name} unoptimized width={120} height={50} className="h-10 w-auto animate-pulse" priority />
    </div>
  );
}

function AppState({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const inBrowser = useInBrowser();
  const me = useMe().data;
  const settings = useSettingsQuery().data;
  const users = useUsers().data;

  // Warm every page's data once, so first visits are instant as well.
  useEffect(() => {
    warmCache(qc);
    const idle = setTimeout(() => import("@/components/Charts"), 1500); // fetch the chart code before it's needed
    return () => clearTimeout(idle);
  }, [qc]);

  const value = useMemo<Ctx | null>(() => {
    if (!me || !settings) return null;
    const list = users ?? [];
    return {
      me,
      isAdmin: me.role === "admin",
      settings,
      users: list,
      activeUsers: list.filter((u) => u.active),
      refreshUsers: () => qc.invalidateQueries({ queryKey: qk.users }),
      // Settings change stale flags and targets, so leads/stats/logs refresh too.
      refreshSettings: async () => {
        await qc.invalidateQueries({ queryKey: qk.settings });
        qc.invalidateQueries({ queryKey: qk.leads });
        qc.invalidateQueries({ queryKey: qk.statsAll });
        qc.invalidateQueries({ queryKey: qk.dailyLogsAll });
      },
    };
  }, [me, settings, users, qc]);

  // Only the very first visit on a device waits here; after that the saved copy is used.
  if (!inBrowser || !value) return <Splash />;
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp must be used inside AppProvider");
  return c;
}
