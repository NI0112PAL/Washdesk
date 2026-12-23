"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Crown, Eye, EyeOff, Lock, Mail, ShieldCheck, Store, User as UserIcon, Wrench, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { InstallAppButton } from "@/components/pwa/install-button";
import { isSupabaseConfigured } from "@/lib/demo-data";
import { Button, Input, Logo } from "@/components/ui";
import type { DemoPersona } from "@/lib/data/demo-repo";
import type { TranslationKey } from "@/lib/i18n/translations";

const PERSONAS: { id: DemoPersona; icon: typeof Crown; title: TranslationKey; desc: TranslationKey }[] = [
  { id: "owner", icon: Crown, title: "role.owner", desc: "login.demoOwnerDesc" },
  { id: "manager", icon: Store, title: "role.manager", desc: "login.demoManagerDesc" },
  { id: "cashier", icon: Wallet, title: "role.cashier", desc: "login.demoCashierDesc" },
  { id: "operator", icon: Wrench, title: "role.operator", desc: "login.demoOperatorDesc" },
  { id: "super_admin", icon: ShieldCheck, title: "nav.superAdmin", desc: "login.demoAdminDesc" },
];

export default function LoginPage() {
  const { enterDemo } = useApp();
  const { t } = useLanguage();
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!configured) {
      setError(t("login.notConfigured"));
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = "/dashboard";
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
        if (error) throw error;
        if (data.session) window.location.href = "/dashboard";
        else setNotice(t("login.checkEmail"));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/invalid login/i.test(msg)) setError(t("login.badCredentials"));
      else if (/failed to fetch/i.test(msg)) setError(t("login.network"));
      else setError(msg || t("login.network"));
    } finally {
      setBusy(false);
    }
  }

  async function demo(p: DemoPersona) {
    await enterDemo(p);
    router.push(p === "super_admin" ? "/super-admin" : "/dashboard");
  }

  const points: TranslationKey[] = ["login.point1", "login.point2", "login.point3", "login.point4"];

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,560px)]">
      {/* Brand panel */}
      <div className="hidden lg:flex flex-col justify-between bg-navy text-white p-12 relative overflow-hidden">
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 w-96 h-96 rounded-full bg-gold/10 blur-3xl" />
        <Logo dark size="lg" tagline className="relative" />
        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">{t("login.leftTitle")}</h2>
          <p className="mt-4 text-white/60">{t("login.leftDesc")}</p>
          <ul className="mt-8 space-y-3">
            {points.map((k) => (
              <li key={k} className="flex items-center gap-3 text-white/80 text-sm">
                <span className="w-5 h-5 rounded-full bg-gold/20 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 text-gold" />
                </span>
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/40">{t("home.footer")}</p>
      </div>

      {/* Form panel */}
      <div className="flex flex-col items-center justify-center min-w-0 p-5 sm:p-10 bg-white">
        <div className="w-full max-w-md min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3 mb-8">
            <Logo tagline className="lg:hidden" />
            <LanguageSwitcher className="ml-auto" />
          </div>

          <InstallAppButton variant="outline" className="w-full mb-6" />

          <h1 className="text-2xl font-bold text-slate-900">{mode === "login" ? t("login.welcomeBack") : t("login.createAccount")}</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">{mode === "login" ? t("login.signInSub") : t("login.signUpSub")}</p>

          {!configured && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 rounded-xl mb-5">
              <strong>{t("login.demoReady")}</strong> {t("login.demoReadyDesc")}
            </div>
          )}
          {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl mb-5">{error}</div>}
          {notice && <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm px-4 py-3 rounded-xl mb-5">{notice}</div>}

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <Input label={t("login.yourName")} icon={<UserIcon className="w-4 h-4" />} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            )}
            <Input label={t("login.email")} icon={<Mail className="w-4 h-4" />} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@business.com" />
            <div className="relative">
              <Input
                label={t("login.password")}
                icon={<Lock className="w-4 h-4" />}
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                hint={mode === "signup" ? t("login.passwordHint") : undefined}
              />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-[34px] text-slate-400 hover:text-slate-700 cursor-pointer">
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              {mode === "login" ? t("login.signInBtn") : t("login.signUpBtn")}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          <button
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError("");
              setNotice("");
            }}
            className="mt-4 w-full text-center text-sm text-primary hover:text-primary-dark font-medium cursor-pointer"
          >
            {mode === "login" ? t("login.noAccount") : t("login.hasAccount")}
          </button>

          <div className="relative my-7">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
            <div className="relative flex justify-center"><span className="bg-white px-3 text-xs uppercase tracking-wide text-slate-400">{t("login.tryDemo")}</span></div>
          </div>

          <p className="text-xs text-slate-500 mb-3">{t("login.demoIntro")}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PERSONAS.map((p) => (
              <button
                key={p.id}
                onClick={() => demo(p.id)}
                className="group flex items-start gap-3 text-left p-3 rounded-xl border border-slate-200 hover:border-primary hover:bg-primary/5 transition-colors cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-primary/10 text-slate-600 group-hover:text-primary flex items-center justify-center shrink-0">
                  <p.icon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">{t(p.title)}</span>
                  <span className="block text-xs text-slate-500 leading-snug">{t(p.desc)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
