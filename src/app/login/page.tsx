"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { ArrowRight, Check, Lock, Mail, ShieldCheck, ShoppingBag, Store, User as UserIcon } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { InstallAppButton } from "@/components/pwa/install-button";
import { isMongoConfigured } from "@/lib/demo-data";
import { Button, Logo } from "@/components/ui";
import { FloatField } from "@/components/auth/float-field";
import { afterPreloader } from "@/components/layout/preloader";
import { clipPath, rimPath, type EdgeState } from "@/components/auth/liquid-edge";
import { cn } from "@/lib/utils";
import type { DemoPersona } from "@/lib/data/demo-repo";
import type { TranslationKey } from "@/lib/i18n/translations";

// Manager, cashier and operator are staff added by the Store Admin, not separate logins here.
const PERSONAS: { id: DemoPersona; icon: typeof Store; title: TranslationKey; desc: TranslationKey }[] = [
  { id: "super_admin", icon: ShieldCheck, title: "nav.superAdmin", desc: "login.demoAdminDesc" },
  { id: "owner", icon: Store, title: "role.owner", desc: "login.demoOwnerDesc" },
];

const DEMO_TILE =
  "group flex items-center gap-2.5 h-11 px-3 rounded-xl border border-white/10 bg-white/[0.03] text-left hover:border-sky-400/50 hover:bg-sky-400/10 transition-colors cursor-pointer";
const DEMO_TILE_ICON =
  "w-7 h-7 rounded-lg bg-white/10 group-hover:bg-sky-400/15 text-slate-300 group-hover:text-sky-300 flex items-center justify-center shrink-0";

const GOOGLE_ENABLED = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

/** Share of the card the video panel covers on wide screens, and its xPercent when it sits on the right. */
const PANEL_W = 54;
const RIGHT = ((100 - PANEL_W) / PANEL_W) * 100;
const CLIP_ID = "login-liquid-clip";

// Wash → dry clean → steam → press montage (Pexels clips, free licence). Phones get the lighter clip.
const VIDEO = {
  wide: { src: "/videos/login-laundry.mp4", poster: "/videos/login-laundry.webp" },
  narrow: { src: "/videos/hero-laundry.mp4", poster: "/videos/hero-laundry.webp" },
};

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

type Mode = "login" | "signup";
type FieldKey = "name" | "id" | "password";

export default function LoginPage() {
  const { enterDemo } = useApp();
  const { t } = useLanguage();
  const router = useRouter();
  const configured = isMongoConfigured();

  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [wide, setWide] = useState(false);
  const [still, setStill] = useState(false); // prefers-reduced-motion

  const cardRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const videoWrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const formColRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const rimRef = useRef<SVGPathElement>(null);
  const fieldRefs = useRef<Partial<Record<FieldKey, HTMLDivElement | null>>>({});

  // Live geometry, read every frame by the ticker (kept out of React state: it changes 60 times a second).
  const edge = useRef<EdgeState>({ inL: 1, inR: 0, surge: 0, phase: 0 });
  const panelX = useRef(RIGHT);
  const wideRef = useRef(false);
  const stillRef = useRef(false);
  const animating = useRef(false);

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (err === "google") setError(t("login.googleError"));
    else if (err === "google_off") setError(t("login.googleOff"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wide (side-by-side card) or phone (panel on top), and reduced motion.
  useEffect(() => {
    const wq = window.matchMedia("(min-width: 1024px)");
    const rq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      wideRef.current = wq.matches;
      stillRef.current = rq.matches;
      setWide(wq.matches);
      setStill(rq.matches);
    };
    sync();
    wq.addEventListener("change", sync);
    rq.addEventListener("change", sync);
    return () => {
      wq.removeEventListener("change", sync);
      rq.removeEventListener("change", sync);
    };
  }, []);

  const draw = useCallback(() => {
    const orient = wideRef.current ? "v" : "h";
    clipRef.current?.setAttribute("d", clipPath(orient, edge.current));
    rimRef.current?.setAttribute("d", rimPath(orient, edge.current));
  }, []);

  /** Put the panel at `x` (xPercent of its own width) and keep the video still behind it, like a window sliding over it. */
  const placePanel = useCallback((x: number) => {
    panelX.current = x;
    gsap.set(panelRef.current, { xPercent: x });
    gsap.set(videoWrapRef.current, { xPercent: (-x * PANEL_W) / 100 });
  }, []);

  // Snap everything to the current layout (first paint, rotation/resize across the breakpoint). Not mid-swap.
  useLayoutEffect(() => {
    if (animating.current) return;
    const toLeft = mode === "signup";
    if (wide) {
      edge.current = { ...edge.current, inL: toLeft ? 0 : 1, inR: toLeft ? 1 : 0, surge: 0 };
      placePanel(toLeft ? 0 : RIGHT);
    } else {
      edge.current = { ...edge.current, inL: 0, inR: 0, surge: 0 };
      placePanel(0);
      gsap.set(videoWrapRef.current, { xPercent: 0 });
    }
    draw();
  }, [wide, mode, draw, placePanel]);

  // The edge ripples slowly all the time.
  useEffect(() => {
    const tick = () => {
      if (!stillRef.current) edge.current.phase += 0.0022 * gsap.ticker.deltaRatio();
      draw();
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [draw]);

  // Video: plays muted in the panel; the lighter clip on phones; paused (poster) for reduced motion or Save-Data.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true; // React does not render `muted` into the server HTML, and autoplay needs it
    const clip = wide ? VIDEO.wide : VIDEO.narrow;
    if (!v.src.endsWith(clip.src)) {
      v.poster = clip.poster;
      v.src = clip.src;
    }
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (still || saveData) v.pause();
    else void v.play().catch(() => {});
  }, [wide, still]);

  // Entrance: card rises, the panel flows in and settles, fields follow. Waits for the preloader to lift.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(card, { opacity: 1 });
      return;
    }
    const isWide = window.matchMedia("(min-width: 1024px)").matches;
    let stop = () => {};
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
      // The laundromat photo eases out of a slight zoom behind everything.
      tl.fromTo(photoRef.current, { scale: 1.12 }, { scale: 1.02, duration: 2.6, ease: "power2.out" }, 0);
      tl.fromTo(card, { opacity: 0, y: 48, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 1, clearProps: "transform" }, 0);
      const m = { x: isWide ? RIGHT + 30 : 0, surge: 0.16 };
      tl.to(m, {
        x: isWide ? RIGHT : 0,
        surge: 0,
        duration: 1.5,
        ease: "elastic.out(1, 0.55)",
        onUpdate: () => {
          if (isWide) placePanel(m.x);
          edge.current.surge = m.surge;
        },
      }, 0.15);
      tl.from(copyRef.current, { opacity: 0, y: 18, duration: 0.8, clearProps: "opacity,transform" }, 0.55);
      tl.from(formColRef.current?.querySelectorAll("[data-anim]") ?? [], { opacity: 0, y: 16, duration: 0.6, stagger: 0.06, clearProps: "opacity,transform" }, 0.35);
      stop = afterPreloader(() => tl.play());
    });
    return () => {
      stop();
      ctx.revert();
    };
  }, [placePanel]);

  /** Sign in ⇄ sign up. Wide: the video panel flows across the card in an uneven liquid wave and the form lands on the other side. */
  function swap() {
    if (animating.current) return;
    const next: Mode = mode === "login" ? "signup" : "login";
    setError("");
    setNotice("");
    setErrors({});
    if (stillRef.current) {
      setMode(next);
      return;
    }
    animating.current = true;
    const form = formColRef.current;
    const copy = copyRef.current;
    const fieldsIn = () =>
      gsap.from(form?.querySelectorAll("[data-anim]") ?? [], { opacity: 0, y: 14, duration: 0.5, stagger: 0.05, ease: "power3.out", clearProps: "opacity,transform" });
    const tl = gsap.timeline({ onComplete: () => void (animating.current = false) });

    if (wideRef.current) {
      const toLeft = next === "signup";
      const from = panelX.current;
      const to = toLeft ? 0 : RIGHT;
      const dir = toLeft ? 1 : -1; // the form travels the same way the panel left
      const m = { x: from };
      tl.to(form, { opacity: 0, x: -dir * 48, filter: "blur(8px)", duration: 0.35, ease: "power2.in" }, 0)
        .to(copy, { opacity: 0, y: 14, duration: 0.25, ease: "power2.in" }, 0)
        .to(m, {
          x: to,
          duration: 1.15,
          ease: "power3.inOut",
          onUpdate: () => {
            placePanel(m.x);
            const p = Math.abs(m.x - from) / Math.abs(to - from || 1);
            edge.current.inL = toLeft ? 1 - p : p;
            edge.current.inR = toLeft ? p : 1 - p;
            // swell in the middle of the flow, a touch late so the wave trails the panel like liquid
            edge.current.surge = Math.sin(Math.PI * Math.min(1, p * 1.08)) * 0.12;
          },
        }, 0.1)
        .add(() => setMode(next), 0.45)
        .set(form, { x: dir * 48 }, 0.46)
        .to(form, { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.65, ease: "power3.out", clearProps: "opacity,transform,filter" }, 0.85)
        .add(fieldsIn, 0.85)
        .to(copy, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out", clearProps: "opacity,transform" }, 1);
    } else {
      // Phones: the panel stays on top; its bottom edge surges like a wave while the form changes underneath.
      tl.to(form, { opacity: 0, y: 18, duration: 0.25, ease: "power2.in" }, 0)
        .to(copy, { opacity: 0, duration: 0.2 }, 0)
        .to(edge.current, { surge: 0.09, duration: 0.4, ease: "power2.out" }, 0)
        .add(() => setMode(next), 0.3)
        .to(edge.current, { surge: 0, duration: 1, ease: "elastic.out(1, 0.45)" }, 0.4)
        .to(form, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out", clearProps: "opacity,transform" }, 0.45)
        .add(fieldsIn, 0.45)
        .to(copy, { opacity: 1, duration: 0.45, clearProps: "opacity" }, 0.5);
    }
  }

  function shake(el: HTMLElement | null | undefined) {
    if (!el || stillRef.current) return;
    gsap.fromTo(el, { x: 0 }, { keyframes: { x: [-10, 9, -7, 5, -2, 0] }, duration: 0.5, ease: "power2.out", clearProps: "transform" });
  }

  function validate(): boolean {
    const e: Partial<Record<FieldKey, string>> = {};
    if (mode === "signup" && name.trim().length < 2) e.name = t("login.errName");
    if (!email.trim()) e.id = t("login.errRequired");
    else if (mode === "signup" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) e.id = t("login.errEmail");
    if (password.length < 6) e.password = password ? t("login.errPassword") : t("login.errRequired");
    setErrors(e);
    const bad = (["name", "id", "password"] as const).filter((k) => e[k]);
    bad.forEach((k) => shake(fieldRefs.current[k]));
    if (bad.length) fieldRefs.current[bad[0]]?.querySelector("input")?.focus();
    return bad.length === 0;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!configured) {
      setError(t("login.notConfigured"));
      shake(formColRef.current);
      return;
    }
    if (!validate()) return;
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
      setDone(true);
      window.location.href = data.user?.role === "super_admin" ? "/super-admin" : "/dashboard";
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/invalid/i.test(msg)) setError(t("login.badCredentials"));
      else if (/failed to fetch/i.test(msg)) setError(t("login.network"));
      else setError(msg || t("login.network"));
      shake(formColRef.current);
    } finally {
      setBusy(false);
    }
  }

  async function demo(p: DemoPersona) {
    await enterDemo(p);
    router.push(p === "super_admin" ? "/super-admin" : "/dashboard");
  }

  const isSignup = mode === "signup";
  const flipped = wide && isSignup; // panel on the left, form on the right
  const points: TranslationKey[] = ["login.point1", "login.point2", "login.point3", "login.point4"];
  const clearError = (k: FieldKey) => errors[k] && setErrors((x) => ({ ...x, [k]: undefined }));

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden bg-backdrop flex flex-col overflow-x-clip">
      {/* Clip path for the video panel, redrawn every frame (see liquid-edge.ts). A plain box until JS runs. */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <clipPath id={CLIP_ID} clipPathUnits="objectBoundingBox">
            <path ref={clipRef} d="M0 0 L1 0 L1 1 L0 1 Z" />
          </clipPath>
          <linearGradient id="login-rim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f2d9a6" />
            <stop offset="0.5" stopColor="#7dd3fc" />
            <stop offset="1" stopColor="#e3b565" />
          </linearGradient>
        </defs>
      </svg>

      {/* HD laundromat photo behind the page (Pexels, free licence: "Photo of Front Load Washing Machines" by
          Ekaterina Belinskaya), darkened so the glass card and text stay easy to read. */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={photoRef}
          src="/images/login-laundry-2400.webp"
          srcSet="/images/login-laundry-1280.webp 1280w, /images/login-laundry-2400.webp 2400w"
          sizes="100vw"
          alt=""
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover scale-[1.02]"
        />
        <div className="absolute inset-0 bg-[#04080c]/70" />
        <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_45%,transparent_0%,rgb(4_8_12/0.55)_100%)]" />
        <div className="absolute inset-x-0 top-0 h-40 bg-linear-to-b from-[#04080c]/80 to-transparent" />
      </div>

      <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-8 pt-4 lg:pt-5">
        <Logo dark tagline className="max-sm:[&_img]:!h-9 max-sm:[&_img]:!w-9" />
        <div className="flex items-center gap-2">
          <InstallAppButton variant="ghost" size="sm" className="hidden sm:inline-flex text-slate-300 hover:text-white" />
          <LanguageSwitcher compact />
        </div>
      </header>

      {/* Wide screens: the card takes the room left under the header (up to 640px), so nothing scrolls. */}
      <main className="flex-1 min-h-0 flex items-center justify-center px-4 sm:px-8 py-4 lg:py-6">
        <div className="relative w-full max-w-[1080px] lg:h-full lg:max-h-[640px]">

          <div ref={cardRef} className="login-intro glass relative z-10 rounded-[2rem] border overflow-hidden lg:grid lg:grid-cols-2 lg:h-full">
            {/* Liquid video panel: on top on phones, one side of the card on wide screens */}
            <div
              ref={panelRef}
              // lg:w-[54%] = PANEL_W
              className="relative h-44 sm:h-64 lg:absolute lg:inset-y-0 lg:left-0 lg:h-auto lg:w-[54%] z-10"
              style={{ clipPath: `url(#${CLIP_ID})` }}
            >
              {/* As wide as the whole card on wide screens (100 / PANEL_W), so the video can stay still while the panel moves. */}
              <div ref={videoWrapRef} className="absolute inset-y-0 left-0 w-full lg:w-[185.19%] overflow-hidden" aria-hidden="true">
                <video
                  ref={videoRef}
                  className="absolute inset-0 h-full w-full object-cover scale-105"
                  poster={VIDEO.wide.poster}
                  muted
                  loop
                  playsInline
                  preload="none"
                  disablePictureInPicture
                />
                <div className="absolute inset-0 bg-navy/55" />
                <div className="absolute inset-0 bg-linear-to-br from-navy/85 via-navy/35 to-sky-900/40" />
                <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_75%_85%,rgb(227_181_101/0.22),transparent_70%)]" />
              </div>
              {/* Glossy rim along the liquid edge */}
              <svg className="pointer-events-none absolute inset-0 h-full w-full [filter:drop-shadow(0_0_6px_rgb(125_211_252/0.7))]" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
                <path ref={rimRef} fill="none" stroke="url(#login-rim)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
              </svg>

              <div
                ref={copyRef}
                className={cn(
                  "relative h-full flex flex-col justify-end gap-3 p-5 pb-9 sm:p-8 sm:pb-12 text-white lg:justify-between lg:py-10",
                  flipped ? "lg:pl-12 lg:pr-[18%]" : "lg:pl-[18%] lg:pr-12"
                )}
              >
                <span className="hidden lg:inline-flex self-start items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-gold-light backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-gold" /> WashDesk · {t("login.storeBadge")}
                </span>
                <div className="max-w-sm">
                  <h2 className="text-xl sm:text-3xl lg:text-[2.1rem] font-extrabold leading-tight tracking-tight" style={{ fontFamily: "var(--font-brand)" }}>
                    {isSignup ? t("login.panelHaveTitle") : t("login.panelNewTitle")}
                  </h2>
                  <p className="mt-2 lg:mt-4 text-sm lg:text-base text-white/75 line-clamp-2 lg:line-clamp-none">
                    {isSignup ? t("login.panelHaveDesc") : t("login.panelNewDesc")}
                  </p>
                  <button
                    type="button"
                    onClick={swap}
                    className="group mt-3 lg:mt-6 inline-flex items-center gap-2 h-10 lg:h-12 px-5 lg:px-6 rounded-full border border-white/30 bg-white/15 text-sm lg:text-base font-semibold text-white backdrop-blur-xl shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_10px_30px_-10px_rgb(2_132_199/0.8)] hover:bg-white/25 transition-colors cursor-pointer"
                  >
                    {isSignup ? t("login.signInBtn") : t("login.signUpBtn")}
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
                <ul className="hidden lg:block space-y-2 [@media(max-height:820px)]:!hidden">
                  {points.map((k) => (
                    <li key={k} className="flex items-center gap-3 text-sm text-white/80">
                      <span className="w-5 h-5 rounded-full bg-gold/25 flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 text-gold" />
                      </span>
                      {t(k)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Form */}
            <div
              ref={formColRef}
              className={cn(
                "relative z-0 flex flex-col min-w-0 px-5 py-6 sm:px-10 sm:py-8 lg:px-12 lg:py-8 lg:row-start-1 lg:overflow-y-auto no-scrollbar",
                flipped ? "lg:col-start-2" : "lg:col-start-1"
              )}
            >
              <div className="w-full max-w-md m-auto">
                <span data-anim className="inline-flex items-center gap-1.5 px-2.5 py-1 mb-2.5 rounded-full bg-primary/15 text-primary text-xs font-semibold">
                  <Store className="w-3.5 h-3.5" /> {t("login.storeBadge")}
                </span>
                <h1 data-anim className="max-sm:mb-4 text-[1.7rem] leading-tight font-extrabold tracking-tight text-white" style={{ fontFamily: "var(--font-brand)" }}>
                  {isSignup ? t("login.createAccount") : t("login.welcomeBack")}
                </h1>
                <p data-anim className="max-sm:hidden text-sm text-slate-400 mt-1 mb-5">{isSignup ? t("login.signUpSub") : t("login.storeSub")}</p>

                {!configured && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 rounded-xl mb-5">
                    <strong>{t("login.demoReady")}</strong> {t("login.demoReadyDesc")}
                  </div>
                )}
                {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl mb-5">{error}</div>}
                {notice && <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm px-4 py-3 rounded-xl mb-5">{notice}</div>}

                {configured && GOOGLE_ENABLED && (
                  <div data-anim>
                    <a
                      href="/api/auth/google"
                      className="flex items-center justify-center gap-3 w-full h-12 rounded-2xl border border-white/15 bg-white/[0.06] text-sm font-semibold text-white hover:bg-white/10 hover:border-white/25 transition-colors"
                    >
                      <GoogleIcon /> {t("login.google")}
                    </a>
                    <div className="relative my-5">
                      <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/10" /></div>
                      <div className="relative flex justify-center"><span className="bg-[#0b1119] rounded-full px-3 text-xs uppercase tracking-wide text-slate-400">{t("login.or")}</span></div>
                    </div>
                  </div>
                )}

                <form onSubmit={submit} noValidate className="space-y-3">
                  {isSignup && (
                    <div data-anim>
                      <FloatField
                        wrapRef={(el) => void (fieldRefs.current.name = el)}
                        label={t("login.yourName")}
                        icon={<UserIcon className="w-4 h-4" />}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          clearError("name");
                        }}
                        error={errors.name}
                        required
                        autoComplete="name"
                      />
                    </div>
                  )}
                  <div data-anim>
                    {isSignup ? (
                      <FloatField
                        key="email"
                        wrapRef={(el) => void (fieldRefs.current.id = el)}
                        label={t("login.email")}
                        icon={<Mail className="w-4 h-4" />}
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearError("id");
                        }}
                        error={errors.id}
                        required
                        autoComplete="email"
                      />
                    ) : (
                      <FloatField
                        key="loginId"
                        wrapRef={(el) => void (fieldRefs.current.id = el)}
                        label={t("login.loginId")}
                        icon={<UserIcon className="w-4 h-4" />}
                        type="text"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearError("id");
                        }}
                        error={errors.id}
                        required
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                      />
                    )}
                  </div>
                  <div data-anim>
                    <FloatField
                      wrapRef={(el) => void (fieldRefs.current.password = el)}
                      label={t("login.password")}
                      icon={<Lock className="w-4 h-4" />}
                      type={show ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearError("password");
                      }}
                      error={errors.password}
                      hint={isSignup ? t("login.passwordHint") : undefined}
                      required
                      minLength={6}
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      trailing={
                        <button
                          type="button"
                          onClick={() => setShow((s) => !s)}
                          aria-pressed={show}
                          className="h-9 px-3 rounded-xl text-xs font-semibold text-sky-300 hover:bg-white/10 cursor-pointer"
                        >
                          {show ? t("login.hide") : t("login.show")}
                        </button>
                      }
                    />
                  </div>
                  <div data-anim>
                    <Button type="submit" size="lg" className={cn("w-full h-12 rounded-2xl text-base shadow-lg shadow-sky-500/25", done && "bg-emerald-600 hover:bg-emerald-600")} loading={busy}>
                      {done ? (
                        <>
                          <Check className="w-5 h-5" /> {t("login.signedIn")}
                        </>
                      ) : (
                        <>
                          {isSignup ? t("login.signUpBtn") : t("login.signInBtn")}
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </Button>
                  </div>
                </form>

                <button data-anim type="button" onClick={swap} className="mt-3 w-full text-center text-sm text-primary hover:text-primary-dark font-medium cursor-pointer">
                  {isSignup ? t("login.hasAccount") : t("login.noAccount")}
                </button>

                {/* Demo: one compact row (the role descriptions show on hover and to screen readers) */}
                <div data-anim className="mt-5 pt-4 border-t border-white/10">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2" title={t("login.demoStoreIntro")}>{t("login.tryDemo")}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {PERSONAS.map((p) => (
                      <button key={p.id} onClick={() => demo(p.id)} title={t(p.desc)} className={DEMO_TILE}>
                        <span className={DEMO_TILE_ICON}>
                          <p.icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-sm font-semibold text-white truncate">{t(p.title)}</span>
                        <span className="sr-only">: {t(p.desc)}</span>
                      </button>
                    ))}
                    {/* Customer side: the demo shop's website, which leads to its order page (no login, like a real customer). */}
                    <Link href="/shop/demo" title={t("login.demoCustomerDesc")} className={cn(DEMO_TILE, "col-span-2")}>
                      <span className={DEMO_TILE_ICON}>
                        <ShoppingBag className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-sm font-semibold text-white truncate">{t("common.customer")}</span>
                      <span className="text-xs text-slate-400 truncate hidden sm:inline">· {t("login.demoCustomerDesc")}</span>
                    </Link>
                  </div>
                </div>

                <div data-anim className="sm:hidden [@media(max-height:760px)]:hidden">
                  <InstallAppButton variant="outline" className="w-full mt-4" />
                </div>
              </div>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
