"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { isSupabaseConfigured } from "@/lib/demo-data";
import { Button, Spinner } from "@/components/ui";
import { Mail, Lock, ArrowRight, Sparkles } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const { enterDemoMode } = useApp();
  const { t } = useLanguage();
  const router = useRouter();
  const supabaseConfigured = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!supabaseConfigured) {
      setError(t("login.demoReadyDesc"));
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
      }
      window.location.href = "/dashboard";
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (msg.toLowerCase().includes("failed to fetch")) {
        setError(t("login.demoReadyDesc"));
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = () => {
    enterDemoMode();
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen bg-navy flex">
      {/* Left branding panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-center items-center p-12">
        <Image
          src="/image_5.png"
          alt="WashDesk"
          width={240}
          height={60}
          className="h-16 w-auto brightness-0 invert mb-8"
          priority
        />
        <h2 className="text-3xl font-bold text-white mb-4 text-center">
          {t("login.leftTitle")}
        </h2>
        <p className="text-white/50 text-center max-w-md">
          {t("login.leftDesc")}
        </p>
      </div>

      {/* Right login form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8">
          <div className="flex justify-end mb-4">
            <LanguageSwitcher />
          </div>

          <div className="lg:hidden flex justify-center mb-6">
            <Image
              src="/image_5.png"
              alt="WashDesk"
              width={180}
              height={48}
              className="h-12 w-auto"
              priority
            />
          </div>

          <h1 className="text-2xl font-bold text-navy mb-1">
            {mode === "login" ? t("login.welcomeBack") : t("login.createAccount")}
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            {mode === "login" ? t("login.signInSub") : t("login.signUpSub")}
          </p>

          {!supabaseConfigured && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs px-4 py-3 rounded-lg mb-4">
              <strong>{t("login.demoReady")}</strong> {t("login.demoReadyDesc")}
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="email"
                placeholder={t("login.emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="password"
                placeholder={t("login.passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </div>
            <Button
              type="submit"
              className="w-full py-3"
              size="lg"
              disabled={loading}
            >
              {loading ? (
                <Spinner className="w-5 h-5" />
              ) : (
                <>
                  {mode === "login" ? t("login.signInBtn") : t("login.signUpBtn")}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-slate-400">{t("login.or")}</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full py-3 border-primary/30 text-primary hover:bg-primary/5"
            onClick={handleDemoLogin}
          >
            <Sparkles className="w-4 h-4" />
            {t("login.previewDemo")}
          </Button>

          <div className="mt-6 text-center">
            <button
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
              className="text-sm text-primary hover:text-primary-dark transition-colors cursor-pointer"
            >
              {mode === "login" ? t("login.noAccount") : t("login.hasAccount")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
