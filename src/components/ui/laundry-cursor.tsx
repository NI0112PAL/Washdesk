"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";

/** Public pages that get the cursor. Staff screens keep the normal one: they are for fast work, not show. */
const PAGES = (path: string) => path === "/" || path === "/login";

/** Things that make the drum spin when hovered. */
const ACTIVE = 'a[href], button:not(:disabled), [role="button"], summary, label[for], select, input[type="checkbox"], input[type="radio"], input[type="submit"]';
/** Places to type in: the custom cursor steps aside for the normal text caret. */
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), textarea, [contenteditable="true"]';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * WashDesk's cursor: a little washing-machine porthole that trails the pointer.
 *  - The water inside sloshes against the direction you move, and its surface keeps flowing.
 *  - Over buttons and links the porthole grows and the water spins like a spin cycle.
 *  - A click squeezes the porthole and splashes a few water drops.
 *  - Over text fields it fades out so the normal caret shows.
 * Mouse/trackpad only (never on touch screens) and off for prefers-reduced-motion. Mounted in the root layout.
 */
export function LaundryCursor() {
  const path = usePathname();
  const on = PAGES(path);
  const layerRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const drumRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<SVGGElement>(null);
  const spinRef = useRef<SVGGElement>(null);
  const waveRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!on) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || still.matches) return;
    const layer = layerRef.current, ring = ringRef.current, drum = drumRef.current, dot = dotRef.current;
    const tilt = tiltRef.current, spin = spinRef.current, wave = waveRef.current;
    if (!layer || !ring || !drum || !dot || !tilt || !spin || !wave) return;

    const root = document.documentElement;
    root.classList.add("wd-cursor-on");

    const ctx = gsap.context(() => {
      gsap.set([ring, dot], { xPercent: -50, yPercent: -50, x: -100, y: -100 });
      gsap.set([tilt, spin], { svgOrigin: "0 0" });
      gsap.set(layer, { autoAlpha: 0 });

      // The porthole lags a little behind the pointer; the dot is right on it.
      const ringX = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3.out" });
      const ringY = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3.out" });
      const dotX = gsap.quickTo(dot, "x", { duration: 0.08, ease: "power2.out" });
      const dotY = gsap.quickTo(dot, "y", { duration: 0.08, ease: "power2.out" });

      // Water surface flows forever (the wave path repeats every 50 units).
      gsap.to(wave, { x: -50, duration: 1.6, ease: "none", repeat: -1 });

      // Slosh: tilt the water against the porthole's own movement, easing back when it stops.
      let lastX = -100, slosh = 0;
      const tick = () => {
        const x = gsap.getProperty(ring, "x") as number;
        const dx = x - lastX;
        lastX = x;
        slosh += (clamp(-dx * 2.2, -38, 38) - slosh) * 0.12;
        gsap.set(tilt, { rotation: slosh });
      };
      gsap.ticker.add(tick);

      let spinning: gsap.core.Tween | null = null;
      let mode: "idle" | "active" | "typing" = "idle";
      const setMode = (next: typeof mode) => {
        if (next === mode) return;
        mode = next;
        gsap.to(ring, { scale: next === "active" ? 1.65 : 1, autoAlpha: next === "typing" ? 0 : 1, duration: 0.45, ease: "back.out(2)" });
        gsap.to(dot, { autoAlpha: next === "idle" ? 1 : 0, duration: 0.2 });
        // see-through water over a button, so its label stays readable through the porthole
        gsap.to(spin, { opacity: next === "active" ? 0.4 : 1, duration: 0.3 });
        if (next === "active") {
          spinning?.kill();
          spinning = gsap.to(spin, { rotation: "+=360", duration: 0.85, ease: "none", repeat: -1 });
        } else if (spinning) {
          spinning.kill();
          spinning = null;
          // finish the turn and settle, like a drum slowing down
          const r = gsap.getProperty(spin, "rotation") as number;
          gsap.to(spin, { rotation: Math.ceil(r / 360) * 360 + 360, duration: 1.1, ease: "power3.out" });
        }
      };

      let shown = false;
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        if (!shown) {
          shown = true;
          gsap.set([ring, dot], { x: e.clientX, y: e.clientY });
          lastX = e.clientX;
          gsap.to(layer, { autoAlpha: 1, duration: 0.3 });
        }
        ringX(e.clientX);
        ringY(e.clientY);
        dotX(e.clientX);
        dotY(e.clientY);
      };
      const onOver = (e: PointerEvent) => {
        const el = e.target instanceof Element ? e.target : null;
        setMode(el?.closest(TYPING) ? "typing" : el?.closest(ACTIVE) ? "active" : "idle");
      };
      const onLeave = () => {
        shown = false;
        gsap.to(layer, { autoAlpha: 0, duration: 0.25 });
      };
      const onDown = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" || mode === "typing") return;
        gsap.fromTo(drum, { scale: 0.78 }, { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.4)", overwrite: "auto" });
        splash(e.clientX, e.clientY);
      };
      const splash = (x: number, y: number) => {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
          const dist = 26 + Math.random() * 26;
          const drop = document.createElement("span");
          drop.className = "wd-drop";
          layer.appendChild(drop);
          gsap.set(drop, { x, y, xPercent: -50, yPercent: -50, rotation: (a * 180) / Math.PI + 90, scale: 0.6 + Math.random() * 0.6 });
          gsap.to(drop, {
            x: x + Math.cos(a) * dist,
            y: y + Math.sin(a) * dist + 14, // a little gravity
            opacity: 0,
            scale: 0.2,
            duration: 0.55 + Math.random() * 0.25,
            ease: "power2.out",
            onComplete: () => drop.remove(),
          });
        }
      };

      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerover", onOver, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      window.addEventListener("pointerdown", onDown, { passive: true });
      return () => {
        gsap.ticker.remove(tick);
        window.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerover", onOver);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        window.removeEventListener("pointerdown", onDown);
      };
    }, layer);

    return () => {
      ctx.revert();
      layer.querySelectorAll(".wd-drop").forEach((d) => d.remove());
      root.classList.remove("wd-cursor-on");
    };
  }, [on]);

  if (!on) return null;
  return (
    <div ref={layerRef} className="wd-cursor pointer-events-none fixed inset-0 z-[10001] invisible" aria-hidden="true">
      <div ref={ringRef} className="absolute left-0 top-0">
        <div ref={drumRef} className="h-10 w-10 rounded-full drop-shadow-[0_0_10px_rgb(56_189_248/0.55)]">
          <svg viewBox="-50 -50 100 100" className="h-full w-full overflow-visible">
            <defs>
              <clipPath id="wd-cursor-door">
                <circle r="40" />
              </clipPath>
              <linearGradient id="wd-cursor-water" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#7dd3fc" stopOpacity="0.95" />
                <stop offset="1" stopColor="#0369a1" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            {/* door glass */}
            <circle r="40" fill="rgb(255 255 255 / 0.08)" />
            <g clipPath="url(#wd-cursor-door)">
              <g ref={spinRef}>
                <g ref={tiltRef}>
                  <g ref={waveRef}>
                    {/* back wave, lighter */}
                    <path d="M-100 2 Q -87.5 -8 -75 2 T -50 2 T -25 2 T 0 2 T 25 2 T 50 2 T 75 2 T 100 2 T 125 2 T 150 2 V 120 H -100 Z" fill="#bae6fd" opacity="0.35" />
                    {/* front wave */}
                    <path d="M-100 8 Q -87.5 0 -75 8 T -50 8 T -25 8 T 0 8 T 25 8 T 50 8 T 75 8 T 100 8 T 125 8 T 150 8 V 120 H -100 Z" fill="url(#wd-cursor-water)" />
                  </g>
                  {/* a sock tumbling in the water: shows the spin */}
                  <path d="M-14 22 q -2 -10 6 -11 l 6 -1 q 2 8 9 8 q 6 1 5 8 q -2 7 -10 5 z" fill="#f0f9ff" opacity="0.9" />
                </g>
              </g>
            </g>
            {/* chrome door rim + inner seal + glare */}
            <circle r="44" fill="none" stroke="rgb(255 255 255 / 0.85)" strokeWidth="6" />
            <circle r="38.5" fill="none" stroke="rgb(15 23 42 / 0.55)" strokeWidth="3" />
            <path d="M-26 -22 A 34 34 0 0 1 -4 -33" fill="none" stroke="white" strokeOpacity="0.8" strokeWidth="5" strokeLinecap="round" />
          </svg>
        </div>
      </div>
      <div ref={dotRef} className="absolute left-0 top-0 h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgb(125_211_252/0.9)]" />
    </div>
  );
}
