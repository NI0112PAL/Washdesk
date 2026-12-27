"use client";

import { useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SERVICE_TYPES, type ServiceType } from "@/lib/types/database";
import { formatCurrency } from "@/lib/utils";
import { Clip } from "./clip";
import type { Motion } from "./motion";
import type { SiteService } from "./site";

const INFO: Record<ServiceType, { img: string; text: string; moving?: boolean }> = {
  "Dry Clean": { img: "dry-clean", text: "Sarees, suits, silk. The things you never risk at home." },
  "Steam Press": { img: "steam-press", moving: true, text: "Flat collars and sharp creases, ready to wear." },
  "Wash & Fold": { img: "wash-fold", text: "The weekly pile, back as one neat stack." },
  "Wash & Iron": { img: "wash-iron", text: "Washed, ironed, on a hanger. Office shirts, sorted." },
  "Stain Removal": { img: "stain", text: "Chai, haldi, ink. Tell us what it was." },
  "Express Wash": { img: "express", moving: true, text: "For the shirt you need sooner than usual." },
};

/** Services as clothes on a rail: the rail slides sideways as you scroll and the cards swing with your speed. */
export function Rail({ services, onPick, motion }: { services: SiteService[]; motion: Motion; onPick: (type: string) => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);

  const cards = useMemo(() => {
    const priced = SERVICE_TYPES.map((type) => ({ type, prices: services.filter((s) => s.service_type === type).map((s) => s.price) }));
    const offered = priced.filter((c) => c.prices.length > 0);
    return (offered.length ? offered : priced).map((c) => ({ type: c.type, from: c.prices.length ? Math.min(...c.prices) : null }));
  }, [services]);

  useEffect(() => {
    const root = rootRef.current, track = trackRef.current;
    if (!root || !track || motion !== "full") return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia(root);
    // Phones swipe the rail sideways themselves (see the stylesheet).
    mm.add("(min-width: 900px)", () => {
      const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
      const swing = gsap.quickTo(".ws-hung", "rotation", { duration: 0.9, ease: "elastic.out(1, 0.35)" });
      let timer = 0;
      gsap.to(track, {
        x: () => -dist(),
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: () => `+=${dist()}`,
          pin: true,
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (t) => {
            swing(gsap.utils.clamp(-6, 6, t.getVelocity() / 320));
            window.clearTimeout(timer);
            timer = window.setTimeout(() => swing(0), 90); // scrolling stopped: swing back to rest
          },
        },
      });
      return () => window.clearTimeout(timer);
    });
    mm.add("(max-width: 899px)", () => {
      const swing = gsap.quickTo(".ws-hung", "rotation", { duration: 0.9, ease: "elastic.out(1, 0.35)" });
      let last = track.scrollLeft, timer = 0;
      const on = () => {
        swing(gsap.utils.clamp(-7, 7, (track.scrollLeft - last) * 0.5));
        last = track.scrollLeft;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => swing(0), 90);
      };
      track.addEventListener("scroll", on, { passive: true });
      return () => {
        window.clearTimeout(timer);
        track.removeEventListener("scroll", on);
      };
    });
    return () => mm.revert();
  }, [cards, motion]);

  return (
    <section ref={rootRef} id="services" className="ws-rail">
      <div className="ws-rail-bar" aria-hidden="true" />
      <ul ref={trackRef} className="ws-rail-track">
        <li className="ws-rail-intro">
          <h2>What can we take off your hands?</h2>
          <p>Pick a hanger to see its prices.</p>
        </li>
        {cards.map((c) => (
          <li key={c.type} className="ws-hung">
            <Image className="ws-hanger" src="/site/hanger.webp" alt="" width={1000} height={451} loading="lazy" />
            <button type="button" className="ws-card" onClick={() => onPick(c.type)}>
              {INFO[c.type].moving
                ? <Clip motion={motion} name={INFO[c.type].img} />
                : <Image src={`/site/${INFO[c.type].img}.webp`} alt="" width={900} height={1200} loading="lazy" />}
              <span className="ws-card-text">
                <strong>{c.type}</strong>
                <span>{INFO[c.type].text}</span>
                {c.from !== null && <em>From {formatCurrency(c.from)}</em>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
