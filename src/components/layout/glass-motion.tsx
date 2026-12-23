"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** Cards whose top is above this share of the screen height count as "already on screen" and never animate. */
const IN_VIEW = 0.95;

/**
 * GSAP scroll motion for every dark glass screen (anything painted `bg-backdrop`: the app, the customer order
 * page, order tracking), on phones and desktops alike. Mounted once in the root layout; idle on other pages.
 *
 *  - Draws the liquid background as a real element (`.liquid-layer`, see globals.css) and, while the page
 *    scrolls, lifts, turns and slightly zooms it, so the glass in front visibly moves over it.
 *  - Glass cards below the fold rise and fade in as they scroll into view, a few at a time. Cards that are
 *    already on screen (including ones that appear when data loads) never animate, so nothing flickers.
 *
 * With prefers-reduced-motion, the background stays still and nothing is hidden or animated.
 */
export function GlassMotion() {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = scrollRef.current;
    if (!layer) return;
    gsap.registerPlugin(ScrollTrigger);

    const root = document.documentElement;
    let motion = false; // false under prefers-reduced-motion
    let reveals: ScrollTrigger[] = [];
    let hidden: HTMLElement[] = [];
    let frame = 0;
    let refreshTimer = 0;

    // Look at the page as it is now: switch the backdrop on or off, and hand new below-the-fold cards to GSAP.
    const sync = () => {
      frame = 0;
      const active = document.querySelector(".bg-backdrop") !== null;
      root.classList.toggle("has-liquid", active);

      // Forget cards that left the page (navigation, list refresh).
      reveals = reveals.filter((t) => {
        if (t.trigger?.isConnected) return true;
        t.kill();
        return false;
      });
      hidden = hidden.filter((el) => el.isConnected);
      if (!motion || !active) return;

      const fresh: HTMLElement[] = [];
      document.querySelectorAll<HTMLElement>(".bg-backdrop .glass:not([data-glass-seen])").forEach((el) => {
        el.dataset.glassSeen = "";
        if (el.parentElement?.closest(".glass")) return; // nested panel: its card moves it
        if (el.closest('[role="dialog"], .fixed, .sticky')) return; // not part of the page scroll
        if (el.offsetParent === null) return; // not displayed
        if (el.getBoundingClientRect().top < window.innerHeight * IN_VIEW) return; // already on screen
        fresh.push(el);
      });
      if (fresh.length === 0) return;

      gsap.set(fresh, { opacity: 0, y: 48, scale: 0.97 });
      hidden.push(...fresh);
      reveals.push(
        ...ScrollTrigger.batch(fresh, {
          start: `top ${IN_VIEW * 100}%`,
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.9,
              ease: "power3.out",
              stagger: 0.08,
              overwrite: true,
              // Leave no transform behind: it would trap position:fixed popovers inside the card.
              clearProps: "opacity,transform",
            }),
        })
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    // Content above a card can grow or shrink without any scrolling (data loads): re-measure the triggers.
    const refreshSoon = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    };

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      motion = true;
      gsap.to(layer, {
        yPercent: -8,
        rotation: 3,
        scale: 1.06,
        ease: "none",
        scrollTrigger: { start: 0, end: "max", scrub: 1 },
      });
      schedule();
      return () => {
        motion = false;
        reveals.forEach((t) => t.kill());
        reveals = [];
        if (hidden.length) gsap.set(hidden, { clearProps: "opacity,transform" });
        hidden = [];
      };
    });

    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, { childList: true, subtree: true });
    const resize = new ResizeObserver(refreshSoon);
    resize.observe(document.body);
    schedule();

    return () => {
      mutations.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(refreshTimer);
      mm.revert();
      document.querySelectorAll<HTMLElement>("[data-glass-seen]").forEach((el) => delete el.dataset.glassSeen);
      root.classList.remove("has-liquid");
    };
  }, []);

  return (
    <div className="liquid-layer" aria-hidden="true">
      <div ref={scrollRef} className="liquid-scroll">
        <div className="liquid-tubes" />
      </div>
    </div>
  );
}
