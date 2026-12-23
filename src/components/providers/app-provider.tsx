"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/demo-data";
import { getRepo, type Repo } from "@/lib/data";
import type { SessionData } from "@/lib/data/types";
import { getDemoPersona, setDemoPersona, resetDemoData, type DemoPersona } from "@/lib/data/demo-repo";
import { highestRole, roleHas, type Permission } from "@/lib/permissions";
import type { Organization, Role, Store, User } from "@/lib/types/database";

export const ALL_STORES = "all";
const ACTIVE_KEY = "washdesk_active_store";

interface AppContextType {
  loading: boolean;
  user: User | null;
  org: Organization | null;
  stores: Store[];
  isSuperAdmin: boolean;
  demoMode: boolean;
  repo: Repo;
  /** needs onboarding (signed in but not part of any business yet) */
  needsOnboarding: boolean;
  /** subscription expired: reads work, writes are rejected */
  locked: boolean;

  activeStoreId: string; // store id or "all"
  setActiveStoreId: (id: string) => void;
  /** the single store in focus (null when "All stores" is selected) */
  currentStore: Store | null;
  /** store ids the current scope covers */
  scopeStoreIds: string[];

  roleFor: (storeId: string) => Role | null;
  can: (perm: Permission, storeId?: string) => boolean;
  /** highest role anywhere in the org */
  topRole: Role | null;

  enterDemo: (persona: DemoPersona) => Promise<void>;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
  resetDemo: () => Promise<void>;
}

const noop = async () => {};
const AppContext = createContext<AppContextType>({
  loading: true, user: null, org: null, stores: [], isSuperAdmin: false, demoMode: false,
  repo: getRepo(true), needsOnboarding: false, locked: false,
  activeStoreId: ALL_STORES, setActiveStoreId: () => {}, currentStore: null, scopeStoreIds: [],
  roleFor: () => null, can: () => false, topRole: null,
  enterDemo: noop, signOut: noop, reload: noop, resetDemo: noop,
});

export const useApp = () => useContext(AppContext);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);
  const [activeStoreId, setActiveStoreIdState] = useState<string>(ALL_STORES);

  const repo = useMemo(() => getRepo(demoMode), [demoMode]);

  const load = useCallback(async (demo: boolean) => {
    try {
      const data = await getRepo(demo).loadSession();
      setSession(data);
      if (data) {
        const saved = typeof window !== "undefined" ? localStorage.getItem(ACTIVE_KEY) : null;
        const ids = data.stores.map((s) => s.id);
        if (saved && (saved === ALL_STORES || ids.includes(saved))) {
          setActiveStoreIdState(ids.length === 1 ? ids[0] : saved);
        } else {
          setActiveStoreIdState(ids.length === 1 ? ids[0] : ALL_STORES);
        }
      }
    } catch (e) {
      console.error("Failed to load session:", e);
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const persona = getDemoPersona();
    if (persona) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDemoMode(true);
      void load(true);
      return;
    }
    if (!isSupabaseConfigured()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return;
    }
    void load(false);
    const { data } = createClient().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") void load(false);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const setActiveStoreId = useCallback((id: string) => {
    setActiveStoreIdState(id);
    if (typeof window !== "undefined") localStorage.setItem(ACTIVE_KEY, id);
  }, []);

  const stores = useMemo(() => session?.stores ?? [], [session]);
  const memberships = useMemo(() => session?.memberships ?? [], [session]);

  const roleFor = useCallback(
    (storeId: string): Role | null => {
      const s = stores.find((x) => x.id === storeId);
      if (!s) return null;
      return highestRole(
        memberships.filter((m) => m.org_id === s.org_id && (m.shop_id === null || m.shop_id === storeId)).map((m) => m.role)
      );
    },
    [stores, memberships]
  );

  const topRole = useMemo(() => highestRole(memberships.map((m) => m.role)), [memberships]);

  const can = useCallback(
    (perm: Permission, storeId?: string) => {
      if (storeId) return roleHas(roleFor(storeId), perm);
      return stores.some((s) => roleHas(roleFor(s.id), perm));
    },
    [roleFor, stores]
  );

  const scopeStoreIds = useMemo(
    () => (activeStoreId === ALL_STORES ? stores.map((s) => s.id) : stores.filter((s) => s.id === activeStoreId).map((s) => s.id)),
    [activeStoreId, stores]
  );
  const currentStore = useMemo(
    () => (activeStoreId === ALL_STORES ? null : stores.find((s) => s.id === activeStoreId) ?? null),
    [activeStoreId, stores]
  );

  const org = session?.org ?? null;
  const locked = Boolean(org && (org.subscription_status === "expired" || org.valid_till < new Date().toISOString().slice(0, 10)));
  const needsOnboarding = Boolean(session && !session.isSuperAdmin && !session.org);

  const enterDemo = useCallback(
    async (persona: DemoPersona) => {
      setDemoPersona(persona);
      setDemoMode(true);
      setLoading(true);
      await load(true);
    },
    [load]
  );

  const signOut = useCallback(async () => {
    if (demoMode) {
      setDemoPersona(null);
      setDemoMode(false);
      setSession(null);
      return;
    }
    await createClient().auth.signOut();
    setSession(null);
  }, [demoMode]);

  const reload = useCallback(() => load(demoMode), [load, demoMode]);

  const resetDemo = useCallback(async () => {
    resetDemoData();
    await load(true);
  }, [load]);

  const value: AppContextType = {
    loading, user: session?.user ?? null, org, stores, isSuperAdmin: session?.isSuperAdmin ?? false,
    demoMode, repo, needsOnboarding, locked, activeStoreId, setActiveStoreId, currentStore, scopeStoreIds,
    roleFor, can, topRole, enterDemo, signOut, reload, resetDemo,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
