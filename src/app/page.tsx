"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles, Zap, Shield, Smartphone } from "lucide-react";
import { Button } from "@/components/ui";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";

export default function HomePage() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-navy text-white">
      {/* Header */}
      <header className="border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <Image
            src="/image_5.png"
            alt="WashDesk"
            width={160}
            height={40}
            className="h-10 w-auto brightness-0 invert"
            priority
          />
          <div className="flex items-center gap-3">
            <LanguageSwitcher dark />
            <Link
              href="/login"
              className="text-sm text-white/70 hover:text-white transition-colors"
            >
              {t("home.signIn")}
            </Link>
            <Link href="/login">
              <Button variant="default" size="md">
                {t("home.getStarted")} <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="py-20 lg:py-32 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-primary/20 rounded-full text-primary-light text-sm font-medium mb-8">
            <Sparkles className="w-4 h-4" />
            {t("home.badge")}
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-7xl font-extrabold tracking-tight mb-6">
            {t("home.heroTitle1")}
            <br />
            <span className="text-primary-light">{t("home.heroTitle2")}</span>
          </h1>
          <p className="text-lg sm:text-xl text-white/60 max-w-2xl mx-auto mb-10">
            {t("home.heroDesc")}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/login">
              <Button size="lg" className="text-base px-8 py-4">
                {t("home.startTrial")} <ArrowRight className="w-5 h-5" />
              </Button>
            </Link>
            <Link href="/track/demo/1001">
              <Button
                variant="outline"
                size="lg"
                className="text-base px-8 py-4 border-white/20 text-white hover:bg-white/10"
              >
                {t("home.viewDemo")}
              </Button>
            </Link>
          </div>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-8 pb-20">
          {[
            {
              icon: Zap,
              title: t("home.f1Title"),
              desc: t("home.f1Desc"),
            },
            {
              icon: Smartphone,
              title: t("home.f2Title"),
              desc: t("home.f2Desc"),
            },
            {
              icon: Shield,
              title: t("home.f3Title"),
              desc: t("home.f3Desc"),
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="bg-white/5 backdrop-blur rounded-2xl p-8 border border-white/10 card-hover"
            >
              <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center mb-5">
                <feature.icon className="w-6 h-6 text-primary-light" />
              </div>
              <h3 className="text-xl font-bold mb-2">{feature.title}</h3>
              <p className="text-white/50 leading-relaxed">{feature.desc}</p>
            </div>
          ))}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-sm text-white/40">
          © {new Date().getFullYear()} {t("home.footer")}
        </div>
      </footer>
    </div>
  );
}
