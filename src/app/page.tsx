"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, Building2, MessageCircle, Printer, QrCode, ShieldCheck, Smartphone, Store, Users, Zap } from "lucide-react";
import { Button, Logo } from "@/components/ui";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { InstallAppButton } from "@/components/pwa/install-button";
import type { TranslationKey } from "@/lib/i18n/translations";

const FEATURES: { icon: typeof Zap; title: TranslationKey; desc: TranslationKey }[] = [
  { icon: Zap, title: "home.f1Title", desc: "home.f1Desc" },
  { icon: Building2, title: "home.f4Title", desc: "home.f4Desc" },
  { icon: Users, title: "home.f5Title", desc: "home.f5Desc" },
  { icon: QrCode, title: "home.f2Title", desc: "home.f2Desc" },
  { icon: MessageCircle, title: "home.f6Title", desc: "home.f6Desc" },
  { icon: BarChart3, title: "home.f7Title", desc: "home.f7Desc" },
  { icon: Printer, title: "home.f8Title", desc: "home.f8Desc" },
  { icon: ShieldCheck, title: "home.f3Title", desc: "home.f3Desc" },
];

export default function HomePage() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-navy text-white">
      <header className="border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Logo dark tagline />
          <div className="flex items-center gap-3">
            <LanguageSwitcher dark compact className="hidden sm:inline-flex" />
            <Link href="/login" className="text-sm text-white/70 hover:text-white">{t("home.signIn")}</Link>
            <Link href="/login"><Button variant="gold" size="md">{t("home.getStarted")} <ArrowRight className="w-4 h-4" /></Button></Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <section className="py-16 lg:py-28 text-center relative">
          <div className="absolute inset-x-0 top-0 -z-0 mx-auto h-72 w-72 rounded-full bg-gold/15 blur-3xl" />
          <span className="relative inline-flex items-center gap-2 px-4 py-1.5 bg-gold/10 border border-gold/30 rounded-full text-gold-light text-sm font-medium mb-7">
            <Building2 className="w-4 h-4" /> {t("home.badge")}
          </span>
          <h1 className="relative text-4xl sm:text-5xl lg:text-7xl font-extrabold tracking-tight mb-6">
            {t("home.heroTitle1")}
            <br />
            <span className="text-gold">{t("home.heroTitle2")}</span>
          </h1>
          <p className="relative text-lg sm:text-xl text-white/60 max-w-2xl mx-auto mb-10">{t("home.heroDesc")}</p>
          <div className="relative flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/login"><Button variant="gold" size="lg" className="px-8">{t("home.startTrial")} <ArrowRight className="w-5 h-5" /></Button></Link>
            <Link href="/order/demo"><Button variant="outline" size="lg" className="px-8 bg-transparent border-white/25 text-white hover:bg-white/10">{t("home.viewDemo")}</Button></Link>
            <InstallAppButton variant="outline" size="lg" className="px-8 bg-transparent border-white/25 text-white hover:bg-white/10" />
          </div>
        </section>

        {/* Two public modules. Super Admin (/admin) is intentionally not linked here. */}
        <section className="pb-16">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center mb-8">{t("home.modulesTitle")}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl mx-auto">
            <div className="flex flex-col bg-white/5 rounded-2xl p-6 sm:p-8 border border-white/10">
              <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center mb-4">
                <Store className="w-6 h-6 text-primary-light" />
              </div>
              <h3 className="text-xl font-bold mb-2">{t("home.storeTitle")}</h3>
              <p className="text-white/60 leading-relaxed mb-6 flex-1">{t("home.storeDesc")}</p>
              <Link href="/login" className="self-start"><Button variant="gold" size="md">{t("home.storeCta")} <ArrowRight className="w-4 h-4" /></Button></Link>
            </div>
            <div className="flex flex-col bg-white/5 rounded-2xl p-6 sm:p-8 border border-white/10">
              <div className="flex gap-2 mb-4">
                <div className="w-12 h-12 bg-emerald-500/15 rounded-xl flex items-center justify-center">
                  <Smartphone className="w-6 h-6 text-emerald-400" />
                </div>
                <div className="w-12 h-12 bg-emerald-500/15 rounded-xl flex items-center justify-center">
                  <MessageCircle className="w-6 h-6 text-emerald-400" />
                </div>
              </div>
              <h3 className="text-xl font-bold mb-2">{t("home.customerTitle")}</h3>
              <p className="text-white/60 leading-relaxed mb-6 flex-1">{t("home.customerDesc")}</p>
              <Link href="/order/demo" className="self-start"><Button variant="outline" size="md" className="bg-transparent border-white/25 text-white hover:bg-white/10">{t("home.customerCta")} <ArrowRight className="w-4 h-4" /></Button></Link>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-20">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-white/5 rounded-2xl p-6 border border-white/10 hover:bg-white/[0.08] hover:border-gold/30 transition-colors">
              <div className="w-11 h-11 bg-gold/15 rounded-xl flex items-center justify-center mb-4">
                <f.icon className="w-5 h-5 text-gold" />
              </div>
              <h3 className="font-bold mb-1.5">{t(f.title)}</h3>
              <p className="text-sm text-white/55 leading-relaxed">{t(f.desc)}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-gold/20 py-8 text-center text-sm text-white/40">
        © {new Date().getFullYear()} {t("home.footer")}
      </footer>
    </div>
  );
}
