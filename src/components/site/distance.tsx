"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Motion } from "./motion";
import { quoteDelivery, type DeliverySettings } from "@/lib/delivery";
import { formatCurrency } from "@/lib/utils";

/** Pickup charge by distance, as rings over a neighbourhood seen from above. Uses the same rule as the order page and the bill. */
export function Distance({ rules, orderHref, motion }: { rules: DeliverySettings; orderHref: string; motion: Motion }) {
  const rootRef = useRef<HTMLElement>(null);
  const [km, setKm] = useState(Math.min(3, rules.max_km));
  const [big, setBig] = useState(false);
  const [fast, setFast] = useState(false);

  const span = rules.max_km * 1.15;
  const subtotal = big ? rules.min_order : 0;
  const q = quoteDelivery(rules, { subtotal, km, express: fast });
  const fee = q.delivery_fee === null ? null : q.delivery_fee + q.express_fee;
  const R = (k: number) => (k / span) * 190; // km -> svg units
  const a = -0.62;

  useEffect(() => {
    const root = rootRef.current;
    if (!root || motion !== "full") return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(".ws-map-photo", { scale: 1.5, rotation: -14 }, {
        scale: 1.08, rotation: 0, ease: "none",
        scrollTrigger: { trigger: root, start: "top 90%", end: "top top", scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, [motion]);

  return (
    <section ref={rootRef} id="pickup" className="ws-dist">
      <div className="ws-map-wrap" aria-hidden="true">
        <Image className="ws-map-photo" src="/site/map.webp" alt="" width={1800} height={1500} loading="lazy" />
        <svg className="ws-map" viewBox="-200 -200 400 400">
          <circle r={R(rules.max_km)} fill="rgb(11 34 80 / .12)" stroke="#e3b565" strokeWidth="2.5" />
          {Array.from({ length: Math.floor(rules.max_km) - 1 }, (_, i) => <circle key={i} r={R(i + 1)} fill="none" stroke="#fff" strokeOpacity=".5" />)}
          <circle className="ws-free" r={R(q.free_km)} />
          <line x1="0" y1="0" x2={Math.cos(a) * R(km)} y2={Math.sin(a) * R(km)} stroke="#fff" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
          <circle r="7" fill="#e3b565" stroke="#fff" strokeWidth="2.5" />
          <circle cx={Math.cos(a) * R(km)} cy={Math.sin(a) * R(km)} r="8" fill={q.out_of_range ? "#94a3b8" : "#f43f8e"} stroke="#fff" strokeWidth="2.5" />
        </svg>
      </div>

      <div className="ws-dist-text">
        <h2>How far are you from the shop?</h2>
        <p className="ws-fee" aria-live="polite">
          {fee === null ? "Ask us" : fee === 0 ? "Free" : formatCurrency(fee)}
          <span>
            {fee === null
              ? `Past ${rules.max_km} km the shop confirms the charge with you.`
              : `pickup and drop at ${km} km${fast ? `, fast service included` : ""}`}
          </span>
        </p>
        <label className="ws-range" style={{ "--at": `${(km / span) * 100}%` } as CSSProperties}>
          <span>Distance: {km} km</span>
          <input type="range" min={0.5} max={Math.round(span * 2) / 2} step={0.5} value={km} onChange={(e) => setKm(Number(e.target.value))} />
        </label>
        <div className="ws-checks">
          {rules.min_order > 0 && rules.free_km > rules.base_free_km && (
            <label><input type="checkbox" checked={big} onChange={(e) => setBig(e.target.checked)} /> My order is {formatCurrency(rules.min_order)} or more</label>
          )}
          {rules.express_enabled && (
            <label><input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> Fast pickup and drop{rules.express_fee > 0 ? ` (+${formatCurrency(rules.express_fee)})` : ""}</label>
          )}
        </div>
        <Link className="ws-btn ws-btn-gold ws-btn-lg" href={orderHref}>Order a pickup</Link>
      </div>
    </section>
  );
}
