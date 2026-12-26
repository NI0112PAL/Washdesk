"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { quoteDelivery, type DeliverySettings } from "@/lib/delivery";
import { formatCurrency } from "@/lib/utils";

/** Pickup charge by distance, on a tilted map of rings. Uses the same rule as the order page and the bill. */
export function Distance({ rules, orderHref }: { rules: DeliverySettings; orderHref: string }) {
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
    if (!root) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia(root);
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(".ws-map", { rotateX: 12, rotateZ: -50, scale: 0.7 }, {
        rotateX: 56, rotateZ: -18, scale: 1, ease: "none",
        scrollTrigger: { trigger: root, start: "top 90%", end: "center center", scrub: 0.8 },
      });
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={rootRef} id="pickup" className="ws-dist">
      <div className="ws-map-wrap" aria-hidden="true">
        <svg className="ws-map" viewBox="-200 -200 400 400">
          <defs>
            {/* streets */}
            <pattern id="ws-streets" width="62" height="54" patternUnits="userSpaceOnUse" patternTransform="rotate(17)">
              <rect width="62" height="54" fill="#2c62b8" />
              <g fill="#174287"><rect x="3" y="3" width="26" height="20" rx="2" /><rect x="33" y="3" width="26" height="20" rx="2" /><rect x="3" y="27" width="15" height="24" rx="2" /><rect x="22" y="27" width="37" height="24" rx="2" /></g>
              <rect x="36" y="31" width="12" height="16" rx="3" fill="#2f8f86" />
            </pattern>
          </defs>
          <circle r={R(rules.max_km)} fill="url(#ws-streets)" />
          <circle r={R(rules.max_km)} fill="none" stroke="#e3b565" strokeWidth="3" />
          {Array.from({ length: Math.floor(rules.max_km) - 1 }, (_, i) => <circle key={i} r={R(i + 1)} fill="none" stroke="#fff" strokeOpacity=".22" />)}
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
