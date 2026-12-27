"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  BarChart3,
  Bell,
  Building2,
  Check,
  ChevronsUpDown,
  CreditCard,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store as StoreIcon,
  Users,
  UserCircle2,
  X,
  Lock,
  WifiOff,
} from "lucide-react";
import { ALL_STORES, useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { InstallAppButton } from "@/components/pwa/install-button";
import { Avatar, Logo, Skeleton } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { Permission } from "@/lib/permissions";
import { getDemoPersona, type DemoPersona } from "@/lib/data/demo-repo";
import type { TranslationKey } from "@/lib/i18n/translations";

interface NavItem {
  href: string;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
  perm?: Permission;
  superAdminOnly?: boolean;
  hideForSuperAdmin?: boolean;
}

const NAV: NavItem[] = [
  { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard, hideForSuperAdmin: true },
  { href: "/orders", labelKey: "nav.orders", icon: ShoppingBag, perm: "orders.view" },
  { href: "/orders/new", labelKey: "nav.newOrder", icon: PlusCircle, perm: "orders.create" },
  { href: "/requests", labelKey: "nav.requests", icon: Inbox, perm: "orders.view" },
  { href: "/customers", labelKey: "nav.customers", icon: Users, perm: "customers.view" },
  { href: "/photos", labelKey: "nav.photos", icon: Camera, perm: "orders.view" },
  { href: "/reports", labelKey: "nav.reports", icon: BarChart3, perm: "reports.view" },
  { href: "/stores", labelKey: "nav.stores", icon: Building2, perm: "stores.manage" },
  { href: "/team", labelKey: "nav.team", icon: UserCircle2, perm: "team.manage" },
  { href: "/settings", labelKey: "nav.settings", icon: Settings, perm: "store.settings" },
  // Super Admin (platform owner) modules
  { href: "/super-admin", labelKey: "nav.dashboard", icon: LayoutDashboard, superAdminOnly: true },
  { href: "/super-admin/businesses", labelKey: "admin.businessesLbl", icon: ShieldCheck, superAdminOnly: true },
  { href: "/super-admin/stores", labelKey: "nav.shops", icon: StoreIcon, superAdminOnly: true },
  { href: "/super-admin/plans", labelKey: "admin.tabPlans", icon: CreditCard, superAdminOnly: true },
];

/** Short two-tone beep. Browsers may block audio until the user has clicked once; that is fine. */
function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1175].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.17);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    /* no sound is fine */
  }
}

/**
 * Number of customer requests waiting for staff. Polls every 15s. When a NEW one arrives it shows a toast,
 * beeps, and flashes the browser tab title ("(2) New order!") until staff look at the inbox.
 */
function useNewRequestCount(enabled: boolean): number {
  const { repo, scopeStoreIds } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [count, setCount] = useState(0);
  const prev = useRef<number | null>(null);
  const key = scopeStoreIds.join(",");

  useEffect(() => {
    if (!enabled || scopeStoreIds.length === 0) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const n = await repo.countNewRequests(scopeStoreIds);
        if (cancelled) return;
        if (prev.current !== null && n > prev.current) {
          toast.info(t("req.new"));
          beep();
        }
        prev.current = n;
        setCount(n);
      } catch {
        /* badge is best-effort */
      }
    };
    void tick();
    const timer = setInterval(tick, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, repo, key]);

  // Flash the tab title so it is noticed even when WashDesk is in a background tab.
  const active = enabled ? count : 0;
  useEffect(() => {
    if (active === 0) return;
    const original = document.title;
    let on = false;
    const flash = setInterval(() => {
      on = !on;
      document.title = on ? `(${active}) ${t("req.newOrder1")}` : original;
    }, 1000);
    return () => {
      clearInterval(flash);
      document.title = original;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return active;
}

/** Live connection status, so staff know why a screen is empty or a save failed. */
function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

// Store Admin staff roles only; Super Admin is a separate module (/admin).
const PERSONAS: DemoPersona[] = ["owner", "manager", "cashier", "operator"];

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOut();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, onOut, active]);
}

/* ------------------------------ Store switcher ----------------------------- */
function StoreSwitcher() {
  const { stores, activeStoreId, setActiveStoreId, currentStore, org } = useApp();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);

  if (stores.length === 0) return null;
  const label = currentStore ? currentStore.name : t("shell.allStores");
  const multi = stores.length > 1;

  return (
    <div className="relative min-w-0" ref={ref}>
      <button
        onClick={() => multi && setOpen((o) => !o)}
        className={cn(
          "flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left min-w-0 max-w-full",
          multi ? "hover:border-primary/50 cursor-pointer" : "cursor-default"
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <StoreIcon className="w-4 h-4" />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block text-[11px] text-slate-500 truncate">{org?.name}</span>
          <span className="block text-sm font-semibold text-slate-900 truncate max-w-[11rem] sm:max-w-[16rem]">{label}</span>
        </span>
        {multi && <ChevronsUpDown className="w-4 h-4 text-slate-400 shrink-0" />}
      </button>
      {open && (
        <div role="listbox" className="absolute z-50 mt-2 w-72 max-w-[calc(100vw-4.5rem)] rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 animate-fade-in">
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t("shell.switchStore")}</p>
          {[{ id: ALL_STORES, name: t("shell.allStores"), sub: `${stores.length} ${t("nav.stores").toLowerCase()}` }, ...stores.map((s) => ({ id: s.id, name: s.name, sub: s.code ?? "" }))].map((o) => (
            <button
              key={o.id}
              role="option"
              aria-selected={activeStoreId === o.id}
              onClick={() => {
                setActiveStoreId(o.id);
                setOpen(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
            >
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-slate-900 truncate">{o.name}</span>
                {o.sub && <span className="block text-xs text-slate-500">{o.sub}</span>}
              </span>
              {activeStoreId === o.id && <Check className="w-4 h-4 text-primary shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------- User menu -------------------------------- */
function UserMenu() {
  const { user, topRole, signOut, isSuperAdmin } = useApp();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  if (!user) return null;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label="Account" className="rounded-full focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer">
        <Avatar name={user.name || user.email} />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white shadow-xl animate-fade-in overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-900 truncate">{user.name || user.email}</p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
            <span className="inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              {isSuperAdmin ? t("nav.superAdmin") : topRole ? t(`role.${topRole}` as TranslationKey) : ""}
            </span>
          </div>
          <button
            onClick={async () => {
              await signOut();
              window.location.href = isSuperAdmin ? "/admin" : "/login";
            }}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> {t("nav.signOut")}
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Demo banner -------------------------------- */
function DemoBanner() {
  const { demoMode, enterDemo, resetDemo } = useApp();
  const { t } = useLanguage();
  const router = useRouter();
  if (!demoMode) return null;
  const current: DemoPersona = getDemoPersona() ?? "owner";
  return (
    <div className="bg-amber-50 border-b border-amber-200 px-3 py-1.5 flex items-center gap-2 flex-wrap text-xs text-amber-900 no-print">
      <span className="font-semibold">{t("shell.demoMode")}</span>
      {current === "super_admin" ? (
        <span>· {t("nav.superAdmin")}</span>
      ) : (<>
      <span className="hidden sm:inline">· {t("shell.viewingAs")}</span>
      <select
        value={current}
        onChange={async (e) => {
          await enterDemo(e.target.value as DemoPersona);
          router.push("/dashboard");
        }}
        className="bg-white border border-amber-300 rounded-md px-1.5 py-0.5 font-medium cursor-pointer"
        aria-label={t("shell.viewingAs")}
      >
        {PERSONAS.map((p) => (
          <option key={p} value={p}>
            {t(`role.${p}` as TranslationKey)}
          </option>
        ))}
      </select>
      </>)}
      <button onClick={() => resetDemo()} className="ml-auto inline-flex items-center gap-1 font-medium hover:underline cursor-pointer">
        <RotateCcw className="w-3 h-3" /> {t("shell.resetDemo")}
      </button>
    </div>
  );
}

/* --------------------------------- Shell ----------------------------------- */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { loading, user, isSuperAdmin, needsOnboarding, can, locked } = useApp();
  const { t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const online = useOnline();
  const newRequests = useNewRequestCount(Boolean(user) && !isSuperAdmin && !needsOnboarding && can("orders.view"));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false);
  }, [pathname]);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(pathname.startsWith("/super-admin") ? "/admin" : "/login");
    else if (needsOnboarding) router.replace("/onboarding");
    else if (isSuperAdmin && !pathname.startsWith("/super-admin")) router.replace("/super-admin");
    else if (!isSuperAdmin && pathname.startsWith("/super-admin")) router.replace("/dashboard");
  }, [loading, user, needsOnboarding, isSuperAdmin, pathname, router]);

  if (loading || !user || needsOnboarding) {
    return (
      <div className="min-h-screen bg-backdrop flex items-center justify-center">
        <div className="w-72 space-y-3">
          <Logo className="justify-center w-full" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
    );
  }

  const items = NAV.filter((n) => {
    if (n.superAdminOnly) return isSuperAdmin;
    if (isSuperAdmin) return false;
    if (n.perm) return can(n.perm);
    return true;
  });
  const isActive = (href: string) =>
    href === "/super-admin"
      ? pathname === href
      : href === "/orders"
      ? pathname === "/orders" || (pathname.startsWith("/orders/") && !pathname.startsWith("/orders/new"))
      : pathname === href || pathname.startsWith(href + "/");

  const mobileTabs = items.filter((n) => ["/dashboard", "/orders", "/orders/new", "/requests", "/super-admin", "/super-admin/businesses", "/super-admin/stores", "/super-admin/plans"].includes(n.href)).slice(0, 4);

  const NavLink = ({ item, mobile }: { item: NavItem; mobile?: boolean }) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    return (
      <Link
        href={item.href}
        className={cn(
          "flex items-center gap-3 rounded-xl text-sm font-medium transition-colors",
          mobile ? "px-3 py-3" : "px-3 py-2.5",
          active ? "bg-white/10 text-white shadow-[inset_3px_0_0_var(--color-gold)]" : "text-white/65 hover:text-white hover:bg-white/10"
        )}
      >
        <Icon className={cn("w-5 h-5 shrink-0", active && "text-gold")} />
        {t(item.labelKey)}
        {item.href === "/requests" && newRequests > 0 && (
          <span className="ml-auto min-w-6 h-6 px-1.5 rounded-full bg-gold text-navy text-xs font-bold flex items-center justify-center order-blink">{newRequests}</span>
        )}
      </Link>
    );
  };

  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-gold/25 shrink-0">
        <Logo dark />
        <button onClick={() => setDrawer(false)} className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer" aria-label="Close menu">
          <X className="w-5 h-5" />
        </button>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto custom-scrollbar" aria-label="Main">
        {items.map((n) => (
          <NavLink key={n.href} item={n} mobile />
        ))}
      </nav>
      <div className="p-3 border-t border-white/10 space-y-3">
        <InstallAppButton variant="outline" size="sm" className="w-full bg-white/10 border-white/20 text-white hover:bg-white/15" />
        <LanguageSwitcher dark compact className="w-full justify-between" />
        <p className="text-[11px] text-gold-light/50 px-1">© WashDesk · Laundry · Dry Clean · Press</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-backdrop">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 glass-dark z-30">{sidebar}</aside>

      {/* Mobile drawer */}
      {drawer && (
        <>
          <div className="lg:hidden fixed inset-0 z-40 bg-black/60 animate-fade-in" onClick={() => setDrawer(false)} />
          <aside className="lg:hidden fixed inset-y-0 left-0 w-72 max-w-[85vw] glass-dark z-50 animate-fade-in">{sidebar}</aside>
        </>
      )}

      <div className="lg:ml-64 min-h-screen flex flex-col">
        <DemoBanner />
        {!online && (
          <div className="bg-zinc-800 text-white px-4 py-2 text-sm flex items-center gap-2 no-print" role="status">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t("pwa.offline")}</span>
          </div>
        )}
        {locked && (
          <div className="bg-red-600 text-white px-4 py-2 text-sm flex items-center gap-2 no-print" role="alert">
            <Lock className="w-4 h-4 shrink-0" />
            <span>{t("shell.locked")}</span>
          </div>
        )}
        <header className="sticky top-0 z-20 glass-bar border-b h-16 px-3 sm:px-6 flex items-center gap-3 no-print">
          <button onClick={() => setDrawer(true)} className="lg:hidden p-2 -ml-1 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label="Open menu">
            <Menu className="w-5 h-5 text-slate-700" />
          </button>
          {!isSuperAdmin ? <StoreSwitcher /> : <span className="font-semibold text-slate-900">{t("nav.superAdmin")}</span>}
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {newRequests > 0 && (
              <Link
                href="/requests"
                aria-label={`${newRequests} ${t("req.newOrders")}`}
                className="inline-flex items-center gap-2 h-10 px-3 rounded-xl bg-gold-soft border border-gold text-navy text-sm font-bold hover:bg-gold-light/60"
              >
                <span className="relative flex">
                  <Bell className="w-5 h-5" />
                  <span className="order-blink absolute -top-2 -right-2.5 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">{newRequests}</span>
                </span>
                <span className="hidden sm:inline pl-1">{t("req.newOrders")}</span>
              </Link>
            )}
            <LanguageSwitcher compact className="hidden sm:inline-flex" />
            {can("orders.create") && !locked && (
              <Link
                href="/orders/new"
                className="hidden sm:inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-dark shadow-sm shadow-primary/20"
              >
                <PlusCircle className="w-4 h-4" /> {t("nav.newOrder")}
              </Link>
            )}
            <UserMenu />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 pb-28 lg:pb-10 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile bottom tabs */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-bar border-t pb-safe no-print" aria-label="Quick">
        <div className="grid grid-flow-col auto-cols-fr items-end px-1">
          {mobileTabs.map((n) => {
            const Icon = n.icon;
            const active = isActive(n.href);
            const primary = n.href === "/orders/new";
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn("flex flex-col items-center gap-0.5 min-w-0 px-0.5 py-2 text-[11px] font-medium", active ? "text-primary" : "text-slate-500")}
              >
                {primary ? (
                  <span className="-mt-6 w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/30 ring-4 ring-white">
                    <Icon className="w-6 h-6" />
                  </span>
                ) : (
                  <span className="relative">
                    <Icon className="w-5 h-5" />
                    {n.href === "/requests" && newRequests > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center order-blink">{newRequests}</span>
                    )}
                  </span>
                )}
                <span className="max-w-full truncate">{t(n.labelKey)}</span>
              </Link>
            );
          })}
          <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-0.5 min-w-0 px-0.5 py-2 text-[11px] font-medium text-slate-500 cursor-pointer">
            <Menu className="w-5 h-5" />
            <span className="max-w-full truncate">{t("nav.more")}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
