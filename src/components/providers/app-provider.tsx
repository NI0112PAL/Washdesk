"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DEMO_SHOP, DEMO_USER, isSupabaseConfigured } from "@/lib/demo-data";
import type { Shop, User } from "@/lib/types/database";

interface AppContextType {
  user: User | null;
  shop: Shop | null;
  loading: boolean;
  demoMode: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  refreshShop: () => Promise<void>;
}

const AppContext = createContext<AppContextType>({
  user: null,
  shop: null,
  loading: true,
  demoMode: false,
  enterDemoMode: () => {},
  exitDemoMode: () => {},
  refreshShop: async () => {},
});

export const useApp = () => useContext(AppContext);

const DEMO_KEY = "washdesk_demo_mode";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);

  function enterDemoMode() {
    if (typeof window !== "undefined") {
      localStorage.setItem(DEMO_KEY, "true");
    }
    setDemoMode(true);
    setUser(DEMO_USER);
    setShop(DEMO_SHOP);
    setLoading(false);
  }

  function exitDemoMode() {
    if (typeof window !== "undefined") {
      localStorage.removeItem(DEMO_KEY);
    }
    setDemoMode(false);
    setUser(null);
    setShop(null);
  }

  async function loadUserData() {
    if (typeof window !== "undefined" && localStorage.getItem(DEMO_KEY) === "true") {
      setDemoMode(true);
      setUser(DEMO_USER);
      setShop(DEMO_SHOP);
      setLoading(false);
      return;
    }

    if (!isSupabaseConfigured()) {
      setUser(null);
      setShop(null);
      setLoading(false);
      return;
    }

    const supabase = createClient();
    try {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (!authUser) {
        setUser(null);
        setShop(null);
        setLoading(false);
        return;
      }

      const { data: userData } = await supabase
        .from("users")
        .select("*")
        .eq("id", authUser.id)
        .single();

      const typedUser = userData as User | null;

      if (typedUser) {
        setUser(typedUser);
        if (typedUser.shop_id) {
          const { data: shopData } = await supabase
            .from("shops")
            .select("*")
            .eq("id", typedUser.shop_id)
            .single();
          if (shopData) setShop(shopData as Shop);
        }
      }
    } catch (error) {
      console.error("Failed to load user data:", error);
    } finally {
      setLoading(false);
    }
  }

  async function refreshShop() {
    if (demoMode || !user?.shop_id || !isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("shops")
      .select("*")
      .eq("id", user.shop_id)
      .single();
    if (data) setShop(data as Shop);
  }

  useEffect(() => {
    loadUserData();

    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadUserData();
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppContext.Provider
      value={{ user, shop, loading, demoMode, enterDemoMode, exitDemoMode, refreshShop }}
    >
      {children}
    </AppContext.Provider>
  );
}
