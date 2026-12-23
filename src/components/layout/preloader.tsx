"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

const KEY = "wd-preloaded";
const EVENT = "wd:preloaded";
const MIN_MS = 1500; // long enough to see the logo fill up
const MAX_MS = 4000; // never hold the page longer than this

/** Runs `cb` once the preloader starts lifting (at once if there is none). Returns a cancel function. */
export function afterPreloader(cb: () => void): () => void {
  const el = document.getElementById("wd-preloader");
  const w = window as Window & { __wdPreloaded?: boolean };
  if (!el || el.dataset.skip === "1" || w.__wdPreloaded) {
    cb();
    return () => {};
  }
  window.addEventListener(EVENT, cb, { once: true });
  return () => window.removeEventListener(EVENT, cb);
}

/**
 * Liquid preloader with the WashDesk logo, shown on the first full page load of a browser session.
 * The logo tile fills with water from the bottom while ripples spread behind it; once the page has loaded,
 * the whole screen lifts away like a sheet of water with a wavy bottom edge.
 *
 * It is in the server HTML so it covers the page from the very first paint; the inline script right after it
 * hides it before that paint when this session has already seen it.
 */
export function Preloader() {
  const ref = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const el = ref.current;
    const w = window as Window & { __wdPreloaded?: boolean };
    const finish = () => {
      w.__wdPreloaded = true;
      window.dispatchEvent(new Event(EVENT));
    };
    if (!el || el.dataset.skip === "1") {
      finish();
      setGone(true);
      return;
    }
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* private mode: show it every time, fine */
    }

    let done = false;
    let maxTimer = 0;
    let tl: gsap.core.Timeline | null = null;
    const lift = () => {
      if (done) return;
      done = true;
      window.clearTimeout(maxTimer);
      window.removeEventListener("load", onLoad);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.classList.add("is-full"); // top the water up
      tl = gsap.timeline({ onComplete: () => setGone(true) });
      if (still) {
        tl.call(finish).to(el, { opacity: 0, duration: 0.35 });
        return;
      }
      tl.to(el.querySelector(".wd-pl-center"), { scale: 1.08, opacity: 0, duration: 0.45, ease: "power2.in" }, 0.35)
        .call(finish, [], 0.55)
        .to(el.querySelector(".wd-pl-sheet"), { yPercent: -125, duration: 1.05, ease: "power3.inOut" }, 0.5);
    };
    const onLoad = () => window.setTimeout(lift, Math.max(0, MIN_MS - performance.now()));
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    maxTimer = window.setTimeout(lift, Math.max(MAX_MS - performance.now(), 600));

    return () => {
      window.clearTimeout(maxTimer);
      window.removeEventListener("load", onLoad);
      tl?.kill();
    };
  }, []);

  if (gone) return null;
  return (
    <>
      <div id="wd-preloader" ref={ref} className="wd-preloader" role="status" aria-label="Loading WashDesk" suppressHydrationWarning>
        <div className="wd-pl-sheet">
          <div className="wd-pl-center">
            <div className="wd-pl-ripples" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <svg className="wd-pl-logo" viewBox="0 0 120 120" aria-hidden="true">
              <defs>
                <clipPath id="wd-pl-tile">
                  <rect width="120" height="120" rx="27" />
                </clipPath>
                <mask id="wd-pl-water" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
                  <g className="wd-pl-rise">
                    <path className="wd-pl-flow" fill="#fff" d="M-120 10 Q-105 0 -90 10 T-60 10 T-30 10 T0 10 T30 10 T60 10 T90 10 T120 10 T150 10 T180 10 T210 10 T240 10 V200 H-120 Z" />
                  </g>
                </mask>
              </defs>
              {/* empty tile: the logo as a faint outline of itself */}
              <image href="/logo-icon.png" width="120" height="120" opacity="0.16" />
              {/* the logo, filling with water */}
              <image href="/logo-icon.png" width="120" height="120" mask="url(#wd-pl-water)" />
              {/* glowing water line on the surface */}
              <g clipPath="url(#wd-pl-tile)">
                <g className="wd-pl-rise">
                  <path className="wd-pl-flow" fill="none" stroke="#7dd3fc" strokeWidth="2.5" strokeOpacity="0.9" d="M-120 10 Q-105 0 -90 10 T-60 10 T-30 10 T0 10 T30 10 T60 10 T90 10 T120 10 T150 10 T180 10 T210 10 T240 10" />
                </g>
              </g>
              <rect x="1" y="1" width="118" height="118" rx="26" fill="none" stroke="rgb(255 255 255 / 0.25)" strokeWidth="2" />
            </svg>
            <p className="wd-pl-word">
              Wash<span>Desk</span>
            </p>
            <p className="wd-pl-tag">Laundry · Dry Clean · Press</p>
          </div>
          {/* wavy bottom edge that trails the sheet as it lifts */}
          <svg className="wd-pl-edge" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0 H1200 V40 C1050 110 900 10 750 60 C600 110 450 20 300 70 C180 110 80 50 0 80 Z" />
          </svg>
        </div>
      </div>
      <script
        type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: `try{if(sessionStorage.getItem("${KEY}")==="1"){var p=document.getElementById("wd-preloader");if(p){p.dataset.skip="1";p.style.display="none"}}}catch(e){}`,
        }}
      />
    </>
  );
}
