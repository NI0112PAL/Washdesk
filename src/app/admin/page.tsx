"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { isMongoConfigured } from "@/lib/demo-data";
import { Button, Input, Logo } from "@/components/ui";

/** Super Admin (platform owner) sign-in. Not linked from public pages. */
export default function SuperAdminLoginPage() {
  const { enterDemo } = useApp();
  const { t } = useLanguage();
  const router = useRouter();
  const configured = isMongoConfigured();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!configured) {
      setError(t("login.notConfigured"));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      if (data.user?.role !== "super_admin") {
        // Valid shop account, wrong door: drop the session and point to the store login.
        await fetch("/api/auth/signout", { method: "POST" });
        setError(t("admin.notSuper"));
        return;
      }
      window.location.href = "/super-admin";
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/invalid/i.test(msg)) setError(t("login.badCredentials"));
      else if (/failed to fetch/i.test(msg)) setError(t("login.network"));
      else setError(msg || t("login.network"));
    } finally {
      setBusy(false);
    }
  }

  async function demo() {
    await enterDemo("super_admin");
    router.push("/super-admin");
  }

  return (
    <div className="min-h-screen bg-navy flex items-center justify-center p-5 relative overflow-hidden">
      <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-gold/10 blur-3xl" />
      <div className="absolute -bottom-40 -left-20 w-96 h-96 rounded-full bg-primary/20 blur-3xl" />

      <div className="relative w-full max-w-md min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Logo dark tagline />
          <LanguageSwitcher dark compact />
        </div>

        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-2xl">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 mb-3 rounded-full bg-navy text-gold text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" /> {t("nav.superAdmin")}
          </span>
          <h1 className="text-2xl font-bold text-slate-900">{t("login.welcomeBack")}</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">{t("admin.loginSub")}</p>

          {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl mb-5">{error}</div>}

          <form onSubmit={submit} className="space-y-4">
            <Input label={t("login.email")} icon={<Mail className="w-4 h-4" />} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="admin@washdesk.in" />
            <div className="relative">
              <Input
                label={t("login.password")}
                icon={<Lock className="w-4 h-4" />}
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete="current-password"
              />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-[34px] text-slate-400 hover:text-slate-700 cursor-pointer">
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              {t("login.signInBtn")} <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          <Button type="button" variant="outline" size="lg" className="w-full mt-3" onClick={demo}>
            <ShieldCheck className="w-4 h-4" /> {t("admin.demoBtn")}
          </Button>

          <Link href="/login" className="block mt-5 text-center text-sm text-primary hover:text-primary-dark font-medium">
            {t("admin.storeLink")}
          </Link>
        </div>
      </div>
    </div>
  );
}
