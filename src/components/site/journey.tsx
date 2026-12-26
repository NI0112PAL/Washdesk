"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { ShirtScene } from "./shirt-scene";

/** One shirt, start to finish. `width` = how far the big word stretches; `at` = when the caption is on screen. */
const STEPS = [
  { word: "Crumpled", width: 82, ink: "#0b2250", title: "Hand it over as it is", text: "Stained, creased, a week old. We pick it up from your door, or you drop it at the shop.", at: [1.25, 2.25], bg: "#f2990f" },
  { word: "Washed", width: 108, ink: "#ffffff", title: "Cleaned the right way", text: "Cotton gets a wash. Silk, wool and suits get dry cleaned. Tell us about a stain and it is treated first.", at: [2.75, 3.85], bg: "#0a63b5" },
  { word: "Dried", width: 122, ink: "#0b2250", title: "Aired on a hanger", text: "Hung up in its own shape, so it does not come back stiff or stretched.", at: [4.3, 5.3], bg: "#a9d4f5" },
  { word: "Pressed", width: 96, ink: "#ffffff", title: "Ironed by hand", text: "Collar, placket, sleeves, then the back. The last crease goes before the iron does.", at: [5.8, 7.6], bg: "#c4125c" },
  { word: "Folded", width: 116, ink: "#ffffff", title: "Back at your door", text: "Folded, packed and brought home. You get a link on WhatsApp to see where your order is.", at: [8.2, 9.4], bg: "#0b2250" },
] as const;
const END = 9.6;

/** Hero video that closes into a washing-machine porthole, then the 3D shirt's trip through the shop. */
export function Journey({ orderHref }: { orderHref: string }) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const root = rootRef.current, canvas = canvasRef.current, video = videoRef.current;
    if (!root || !canvas || !video) return;
    gsap.registerPlugin(ScrollTrigger);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    video.muted = true; // React leaves this out of the server HTML, and autoplay needs it
    if (!still) void video.play().catch(() => {});

    let scene: ShirtScene | null = null;
    let dead = false;
    let visible = true;
    const s = { stage: 0, enter: 0 };
    const push = () => {
      canvas.style.visibility = s.enter > 0.001 ? "visible" : "hidden";
      scene?.setStage(s.stage);
      scene?.setEnter(s.enter);
      scene?.setRunning(visible && s.enter > 0.001 && !document.hidden);
    };

    import("./shirt-scene")
      .then((m) => m.createShirtScene(canvas, still))
      .then((made) => {
        if (dead) return made.dispose();
        scene = made;
        push();
      })
      .catch(() => root.setAttribute("data-no3d", "")); // no WebGL: captions and words still tell the story

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: still ? true : 0.7,
          onToggle: (t) => {
            visible = t.isActive || t.progress === 0;
            push();
          },
        },
        onUpdate: push,
      });
      // hero -> porthole
      tl.to(".ws-hero-copy", { yPercent: -30, autoAlpha: 0, duration: 0.5 }, 0.08)
        .fromTo(".ws-j-video", { "--r": "150vmax" }, { "--r": "31vmin", duration: 1, ease: "power2.out" }, 0)
        .fromTo(".ws-porthole", { scale: 5, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1, ease: "power2.out" }, 0)
        .to(video, { scale: 0.74, duration: 0.35 }, 0.7) // only once the porthole is smaller than the shrunken video
        .to(".ws-j-video", { "--r": "0vmin", duration: 0.45, ease: "power2.in" }, 1.05)
        .to(".ws-porthole", { scale: 0, rotation: 120, duration: 0.45, ease: "power2.in" }, 1.05)
        .to(s, { enter: 1, duration: 0.6, ease: "back.out(1.5)" }, 1.02);
      // the shirt
      tl.to(s, { stage: 1, duration: 0.9 }, 2.1)
        .to(s, { stage: 2, duration: 0.9 }, 3.7)
        .to(s, { stage: 2.6, duration: 0.6 }, 5.2)
        .to(s, { stage: 3.32, duration: 1.5 }, 5.8)
        .to(s, { stage: 4, duration: 1.1 }, 7.4);

      STEPS.forEach((step, i) => {
        const [a, b] = step.at;
        const last = i === STEPS.length - 1;
        if (i > 0) {
          tl.to(".ws-j-stage", { backgroundColor: step.bg, duration: 0.24 }, a - 0.35);
          tl.to(".ws-steps", { color: step.ink, duration: 0.3 }, a - 0.3);
        }
        // words arrive squeezed and get pulled flat
        tl.fromTo(`.ws-word-${i}`, { "--wd": 50, autoAlpha: 0 }, { "--wd": step.width, autoAlpha: 1, duration: 0.55, ease: "power2.out" }, a - 0.1);
        tl.fromTo(`.ws-cap-${i}`, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.3 }, a);
        tl.fromTo(`.ws-dot-${i}`, { "--on": 0 }, { "--on": 1, duration: 0.2 }, a - 0.1);
        if (!last) {
          tl.to(`.ws-word-${i}`, { "--wd": Math.min(150, step.width * 1.3), autoAlpha: 0, duration: 0.3 }, b);
          tl.to(`.ws-cap-${i}`, { autoAlpha: 0, y: -40, duration: 0.25 }, b);
          tl.to(`.ws-dot-${i}`, { "--on": 0, duration: 0.2 }, b);
        }
      });
      tl.fromTo(".ws-steps", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 1.2);
      tl.to({}, { duration: 0.01 }, END);
    }, root);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !still) scene?.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    };
    const onResize = () => scene?.resize();
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", push);
    return () => {
      dead = true;
      ctx.revert();
      scene?.dispose();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", push);
    };
  }, []);

  const jump = (i: number) => {
    const root = rootRef.current;
    if (!root) return;
    const [a, b] = STEPS[i].at;
    const top = root.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((a + (b - a) * 0.55) / END) * (root.offsetHeight - window.innerHeight), behavior: "smooth" });
  };

  return (
    <section ref={rootRef} className="ws-journey" aria-label="How your clothes are looked after">
      <div className="ws-j-stage">
        <div className="ws-words" aria-hidden="true">
          {STEPS.map((s, i) => <span key={s.word} className={`ws-word ws-word-${i}`}>{s.word}</span>)}
        </div>

        <div className="ws-j-video">
          <video ref={videoRef} poster="/site/hero.jpg" muted loop playsInline preload="auto" disablePictureInPicture aria-hidden="true">
            <source src="/site/hero.mp4" type="video/mp4" />
          </video>
          <div className="ws-hero-copy">
            <h1>Laundry day is off your list.</h1>
            <p>We pick up, wash, dry clean, press and bring it back. You just wear it.</p>
            <div className="ws-row">
              <Link className="ws-btn ws-btn-gold ws-btn-lg" href={orderHref}>Order a pickup</Link>
              <a className="ws-btn ws-btn-clear ws-btn-lg" href="#rates">See prices</a>
            </div>
          </div>
        </div>
        <svg className="ws-porthole" viewBox="-110 -110 220 220" aria-hidden="true">
          <defs>
            <linearGradient id="ws-steel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor="#9fb0c4" /><stop offset=".55" stopColor="#f4f8fc" /><stop offset="1" stopColor="#7286a0" />
            </linearGradient>
          </defs>
          <circle r="93" fill="none" stroke="url(#ws-steel)" strokeWidth="17" />
          <circle r="84" fill="none" stroke="#0b2250" strokeWidth="2.5" />
          {Array.from({ length: 12 }, (_, i) => (
            <circle key={i} r="2.6" cx={(93 * Math.cos((i * Math.PI) / 6)).toFixed(2)} cy={(93 * Math.sin((i * Math.PI) / 6)).toFixed(2)} fill="#5d718c" />
          ))}
        </svg>

        <canvas ref={canvasRef} className="ws-canvas" aria-hidden="true" />

        <ol className="ws-caps">
          {STEPS.map((s, i) => (
            <li key={s.word} className={`ws-cap ws-cap-${i}`}>
              <h2>{s.title}</h2>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="ws-steps">
          {STEPS.map((s, i) => (
            <button key={s.word} type="button" className={`ws-dot-${i}`} onClick={() => jump(i)}><span>{s.word}</span></button>
          ))}
        </div>
      </div>
    </section>
  );
}
