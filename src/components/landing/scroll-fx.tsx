"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";

/**
 * Drives the landing page's scroll-linked effects without re-rendering on every frame:
 * writes `--hero-p` (0→1 while the hero scrolls away) and `--page-p` (0→1 over the whole page)
 * onto `rootRef`, and returns whether the page has left the very top (for the glass header).
 */
export function useLandingScroll(rootRef: RefObject<HTMLElement | null>, heroRef: RefObject<HTMLElement | null>) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const heroH = heroRef.current?.offsetHeight || window.innerHeight;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      root.style.setProperty("--hero-p", Math.min(1, Math.max(0, y / heroH)).toFixed(4));
      root.style.setProperty("--page-p", (max > 0 ? Math.min(1, Math.max(0, y / max)) : 0).toFixed(4));
      setScrolled(y > 12);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [rootRef, heroRef]);
  return scrolled;
}

/** Fades, lifts and un-blurs its children the first time they scroll into view. */
export function Reveal({
  children,
  className,
  delay = 0,
  from = "up",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  from?: "up" | "left" | "right" | "zoom";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={cn("reveal", className)}
      data-from={from}
      data-revealed={shown ? "" : undefined}
      style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}

/** Card with a soft gold glow and border light that follow the pointer. */
export function SpotlightCard({ children, className }: { children: ReactNode; className?: string }) {
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <div onPointerMove={onPointerMove} className={cn("spotlight", className)}>
      {children}
    </div>
  );
}
