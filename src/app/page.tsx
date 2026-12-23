"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, Building2, MessageCircle, Printer, QrCode, ShieldCheck, Smartphone, Store, Users, Zap } from "lucide-react";
import { Button, Logo } from "@/components/ui";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { InstallAppButton } from "@/components/pwa/install-button";
import { Reveal, SpotlightCard, useLandingScroll } from "@/components/landing/scroll-fx";
import { cn } from "@/lib/utils";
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

/** Entrance delay for a `.hero-rise` element. */
const rise = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** Muted looping laundromat clip behind the hero. Stays on the poster image for reduced-motion users. */
function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // React does not render `muted` into the server HTML, so autoplay needs this before play().
    v.muted = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => (reduce.matches ? v.pause() : void v.play().catch(() => {}));
    sync();
    reduce.addEventListener("change", sync);
    return () => reduce.removeEventListener("change", sync);
  }, []);
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <video
        ref={ref}
        className="hero-video absolute inset-0 h-full w-full object-cover will-change-transform"
        src="/videos/hero-laundry.mp4"
        poster="/videos/hero-laundry.webp"
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
      />
      <div className="absolute inset-0 bg-navy/75" />
      <div className="absolute inset-0 bg-linear-to-b from-navy/60 via-transparent to-navy" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,var(--color-navy)_85%)] opacity-70" />
      <div className="hero-dim absolute inset-0 bg-navy" />
    </div>
  );
}

export default function HomePage() {
  const { t } = useLanguage();
  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const scrolled = useLandingScroll(rootRef, heroRef);

  return (
    <div ref={rootRef} className="min-h-screen overflow-x-clip bg-navy text-white">
      {/* Transparent over the video, turns to frosted glass once the page scrolls. */}
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-500",
          scrolled ? "border-white/10 bg-navy/75 shadow-lg shadow-black/20 backdrop-blur-xl" : "border-transparent",
        )}
      >
        <div
          className={cn(
            "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 transition-[height] duration-500",
            scrolled ? "h-16" : "h-20",
          )}
        >
          <Logo dark tagline />
          <div className="flex items-center gap-3">
            <LanguageSwitcher dark compact className="hidden sm:inline-flex" />
            <Link href="/login" className="text-sm text-white/70 hover:text-white transition-colors">{t("home.signIn")}</Link>
            <Link href="/login"><Button variant="gold" size="md">{t("home.getStarted")} <ArrowRight className="w-4 h-4" /></Button></Link>
          </div>
        </div>
        <div
          aria-hidden="true"
          className={cn(
            "scroll-progress absolute inset-x-0 -bottom-px h-0.5 origin-left bg-linear-to-r from-gold-dark via-gold to-gold-light transition-opacity duration-500",
            scrolled ? "opacity-100" : "opacity-0",
          )}
        />
      </header>

      <div ref={heroRef} className="relative isolate overflow-hidden">
        <HeroVideo />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <section className="relative flex min-h-svh flex-col items-center justify-center pt-28 pb-28 text-center">
            <div className="hero-glow pointer-events-none absolute inset-x-0 top-[22%] mx-auto h-72 w-72 rounded-full bg-gold/15 blur-3xl" />
            <div className="hero-parallax relative will-change-transform">
              <span
                className="hero-rise relative inline-flex items-center gap-2 px-4 py-1.5 bg-gold/10 border border-gold/30 rounded-full text-gold-light text-sm font-medium mb-7 backdrop-blur-sm"
                style={rise(100)}
              >
                <Building2 className="w-4 h-4" /> {t("home.badge")}
              </span>
              <h1 className="relative text-4xl sm:text-5xl lg:text-7xl font-extrabold tracking-tight mb-6">
                <span className="hero-rise block" style={rise(250)}>{t("home.heroTitle1")}</span>
                <span className="hero-rise block" style={rise(400)}>
                  <span className="text-shimmer">{t("home.heroTitle2")}</span>
                </span>
              </h1>
              <p className="hero-rise relative text-lg sm:text-xl text-white/60 max-w-2xl mx-auto mb-10" style={rise(560)}>
                {t("home.heroDesc")}
              </p>
              <div className="hero-rise relative flex flex-col sm:flex-row items-center justify-center gap-3" style={rise(720)}>
                <Link href="/login" className="group">
                  <Button variant="gold" size="lg" className="px-8 shadow-lg shadow-gold/20 hover:shadow-xl hover:shadow-gold/30">
                    {t("home.startTrial")} <ArrowRight className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-1" />
                  </Button>
                </Link>
                <Link href="/order/demo"><Button variant="outline" size="lg" className="px-8 bg-transparent border-white/25 text-white hover:bg-white/10 backdrop-blur-sm">{t("home.viewDemo")}</Button></Link>
                <InstallAppButton variant="outline" size="lg" className="px-8 bg-transparent border-white/25 text-white hover:bg-white/10 backdrop-blur-sm" />
              </div>
            </div>

            {/* Scroll hint: fades out as soon as the visitor starts scrolling. */}
            <div className="hero-cue pointer-events-none absolute inset-x-0 bottom-8 flex justify-center" aria-hidden="true">
              <div className="hero-rise" style={rise(1200)}>
                <span className="flex h-10 w-6 justify-center rounded-full border-2 border-white/30 pt-2">
                  <span className="scroll-dot h-2 w-1 rounded-full bg-gold" />
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Two public modules. Super Admin (/admin) is intentionally not linked here. */}
        <section className="pt-16 lg:pt-20 pb-16">
          <Reveal className="group mb-10 text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold">{t("home.modulesTitle")}</h2>
            <span className="mx-auto mt-4 block h-0.5 w-0 rounded-full bg-linear-to-r from-gold/0 via-gold to-gold/0 transition-[width] delay-300 duration-1000 ease-out group-data-revealed:w-28 motion-reduce:transition-none" />
          </Reveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl mx-auto">
            <Reveal from="left">
              <SpotlightCard className="group flex h-full flex-col bg-white/5 rounded-2xl p-6 sm:p-8 border border-white/10 transition-[translate,background-color,box-shadow] duration-500 ease-out hover:-translate-y-1.5 hover:bg-white/[0.07] hover:shadow-2xl hover:shadow-black/30">
                <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center mb-4 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6">
                  <Store className="w-6 h-6 text-primary-light" />
                </div>
                <h3 className="text-xl font-bold mb-2">{t("home.storeTitle")}</h3>
                <p className="text-white/60 leading-relaxed mb-6 flex-1">{t("home.storeDesc")}</p>
                <Link href="/login" className="self-start"><Button variant="gold" size="md">{t("home.storeCta")} <ArrowRight className="w-4 h-4" /></Button></Link>
              </SpotlightCard>
            </Reveal>
            <Reveal from="right" delay={120}>
              <SpotlightCard className="group flex h-full flex-col bg-white/5 rounded-2xl p-6 sm:p-8 border border-white/10 transition-[translate,background-color,box-shadow] duration-500 ease-out hover:-translate-y-1.5 hover:bg-white/[0.07] hover:shadow-2xl hover:shadow-black/30">
                <div className="flex gap-2 mb-4">
                  <div className="w-12 h-12 bg-emerald-500/15 rounded-xl flex items-center justify-center transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6">
                    <Smartphone className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div className="w-12 h-12 bg-emerald-500/15 rounded-xl flex items-center justify-center transition-transform duration-500 delay-75 group-hover:scale-110 group-hover:rotate-6">
                    <MessageCircle className="w-6 h-6 text-emerald-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold mb-2">{t("home.customerTitle")}</h3>
                <p className="text-white/60 leading-relaxed mb-6 flex-1">{t("home.customerDesc")}</p>
                <Link href="/order/demo" className="self-start"><Button variant="outline" size="md" className="bg-transparent border-white/25 text-white hover:bg-white/10">{t("home.customerCta")} <ArrowRight className="w-4 h-4" /></Button></Link>
              </SpotlightCard>
            </Reveal>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-20">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} from="zoom" delay={(i % 4) * 90}>
              <SpotlightCard className="group h-full bg-white/5 rounded-2xl p-6 border border-white/10 transition-[translate,background-color,border-color,box-shadow] duration-500 ease-out hover:-translate-y-1.5 hover:bg-white/[0.08] hover:border-gold/30 hover:shadow-2xl hover:shadow-black/30">
                <div className="w-11 h-11 bg-gold/15 rounded-xl flex items-center justify-center mb-4 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6">
                  <f.icon className="w-5 h-5 text-gold" />
                </div>
                <h3 className="font-bold mb-1.5">{t(f.title)}</h3>
                <p className="text-sm text-white/55 leading-relaxed">{t(f.desc)}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </section>
      </main>

      <footer className="border-t border-gold/20 py-8 text-center text-sm text-white/40">
        © {new Date().getFullYear()} {t("home.footer")}
      </footer>
    </div>
  );
}
