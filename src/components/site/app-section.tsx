"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Motion } from "./motion";

/** The customer ordering app, shown on a phone that turns to face you. */
export function AppSection({ orderHref, motion }: { orderHref: string; motion: Motion }) {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || motion !== "full") return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(".ws-phone", { rotateY: -58, rotateX: 18, rotateZ: 9, y: 120 }, {
        rotateY: 24, rotateX: 5, rotateZ: -3, y: -40, ease: "none",
        scrollTrigger: { trigger: root, start: "top bottom", end: "bottom top", scrub: true },
      });
      gsap.fromTo(".ws-phone img", { yPercent: 0 }, {
        yPercent: -30, ease: "none",
        scrollTrigger: { trigger: root, start: "top 40%", end: "bottom 60%", scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, [motion]);

  return (
    <section ref={rootRef} id="app" className="ws-app">
      <div className="ws-phone-wrap" aria-hidden="true">
        <div className="ws-phone"><div><Image src="/site/app-screen.webp" alt="" width={780} height={2460} loading="lazy" /></div></div>
      </div>
      <div className="ws-app-text">
        <h2>Book it once. Next time, two taps.</h2>
        <dl>
          <div><dt>Nothing to sign up for</dt><dd>Pick clothes, add your address, send. It opens in your browser.</dd></div>
          <div><dt>See where your order is</dt><dd>The shop sends a WhatsApp link: received, processing, ready, delivered.</dd></div>
          <div><dt>Repeat the last order</dt><dd>Past orders stay on your phone, with an Order again button.</dd></div>
        </dl>
        <div className="ws-row">
          <Link className="ws-btn ws-btn-navy ws-btn-lg" href={orderHref}>Open the order app</Link>
        </div>
        <p className="ws-small">Works in Hindi, Gujarati and English. Tap Install app inside to keep it on your home screen.</p>
      </div>
    </section>
  );
}
