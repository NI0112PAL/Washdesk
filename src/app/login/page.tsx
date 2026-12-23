"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, ShieldCheck, Store, User as UserIcon } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { InstallAppButton } from "@/components/pwa/install-button";
import { isMongoConfigured } from "@/lib/demo-data";
import { Button, Input, Logo } from "@/components/ui";
import type { DemoPersona } from "@/lib/data/demo-repo";
import type { TranslationKey } from "@/lib/i18n/translations";

// Manager, cashier and operator are staff added by the Store Admin, not separate logins here.
const PERSONAS: { id: DemoPersona; icon: typeof Store; title: TranslationKey; desc: TranslationKey }[] = [
  { id: "super_admin", icon: ShieldCheck, title: "nav.superAdmin", desc: "login.demoAdminDesc" },
  { id: "owner", icon: Store, title: "role.owner", desc: "login.demoOwnerDesc" },
];

const GOOGLE_ENABLED = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default function LoginPage() {
  const { enterDemo } = useApp();
  const { t } = useLanguage();
  const router = useRouter();
  const configured = isMongoConfigured();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (err === "google") setError(t("login.googleError"));
    else if (err === "google_off") setError(t("login.googleOff"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const body = mode === "login" ? { loginId: email, password } : { name, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      window.location.href = data.user?.role === "super_admin" ? "/super-admin" : "/dashboard";
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/invalid/i.test(msg)) setError(t("login.badCredentials"));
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

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 mb-3 rounded-full bg-primary/10 text-primary text-xs font-semibold">
            <Store className="w-3.5 h-3.5" /> {t("login.storeBadge")}
          </span>
          <h1 className="text-2xl font-bold text-slate-900">{mode === "login" ? t("login.welcomeBack") : t("login.createAccount")}</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">{mode === "login" ? t("login.storeSub") : t("login.signUpSub")}</p>

          {!configured && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 rounded-xl mb-5">
              <strong>{t("login.demoReady")}</strong> {t("login.demoReadyDesc")}
            </div>
          )}
          {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl mb-5">{error}</div>}
          {notice && <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm px-4 py-3 rounded-xl mb-5">{notice}</div>}

          {configured && GOOGLE_ENABLED && (
            <>
              <a
                href="/api/auth/google"
                className="flex items-center justify-center gap-3 w-full h-12 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors"
              >
                <GoogleIcon /> {t("login.google")}
              </a>
              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
                <div className="relative flex justify-center"><span className="bg-white px-3 text-xs uppercase tracking-wide text-slate-400">{t("login.or")}</span></div>
              </div>
            </>
          )}

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <Input label={t("login.yourName")} icon={<UserIcon className="w-4 h-4" />} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            )}
            {mode === "login" ? (
              <Input label={t("login.loginId")} icon={<UserIcon className="w-4 h-4" />} type="text" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="98765 43210 / you@gmail.com" />
            ) : (
              <Input label={t("login.email")} icon={<Mail className="w-4 h-4" />} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@business.com" />
            )}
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

          <p className="text-xs text-slate-500 mb-3">{t("login.demoStoreIntro")}</p>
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
