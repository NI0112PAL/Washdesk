"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  ShoppingBag,
  PlusCircle,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/ui";
import type { TranslationKey } from "@/lib/i18n/translations";

const navItems: { href: string; labelKey: TranslationKey; icon: typeof LayoutDashboard }[] = [
  { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { href: "/orders", labelKey: "nav.orders", icon: ShoppingBag },
  { href: "/orders/new", labelKey: "nav.newOrder", icon: PlusCircle },
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, shop, loading, demoMode, exitDemoMode } = useApp();
  const { t } = useLanguage();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-backdrop">
        <div className="text-center">
          <Spinner className="w-8 h-8 mx-auto mb-3" />
          <p className="text-sm text-slate-500">{t("common.loading")}</p>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    if (demoMode) {
      exitDemoMode();
      window.location.href = "/login";
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  return (
    <div className="min-h-screen bg-backdrop">
      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-30 bg-white border-b border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2">
        <button
          onClick={() => setSidebarOpen(true)}
          className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
        >
          <Menu className="w-5 h-5 text-slate-600" />
        </button>
        <Image
          src="/image_5.png"
          alt="WashDesk"
          width={110}
          height={28}
          className="h-7 w-auto"
          priority
        />
        <LanguageSwitcher compact />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 z-50 h-full w-64 bg-navy text-white transform transition-transform duration-200 ease-in-out lg:transform-none",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="px-6 py-5 flex items-center justify-between border-b border-white/10">
            <Image
              src="/image_5.png"
              alt="WashDesk"
              width={140}
              height={36}
              className="h-9 w-auto brightness-0 invert"
              priority
            />
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 rounded hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Shop info */}
          {shop && (
            <div className="px-6 py-3 border-b border-white/10">
              <p className="text-sm font-medium text-white/90 truncate">
                {shop.name}
              </p>
              <p className="text-xs text-white/50">{user?.role?.replace("_", " ")}</p>
            </div>
          )}

          {/* Language Switcher */}
          <div className="px-4 py-3 border-b border-white/10">
            <LanguageSwitcher dark compact className="w-full justify-between" />
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto custom-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-white/15 text-white"
                      : "text-white/60 hover:text-white hover:bg-white/10"
                  )}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {t(item.labelKey)}
                </Link>
              );
            })}
          </nav>

          {/* Logout */}
          <div className="px-3 py-4 border-t border-white/10">
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-5 h-5" />
              {t("nav.signOut")}
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="lg:ml-64 pt-16 lg:pt-0 min-h-screen">
        <div className="p-4 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
