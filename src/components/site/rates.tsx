"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Minus, Plus } from "lucide-react";
import { GarmentIcon } from "@/components/ui/garment-icon";
import { SERVICE_TYPES } from "@/lib/types/database";
import { formatCurrency } from "@/lib/utils";
import { Glass } from "./glass";
import type { SiteService } from "./site";

/** The shop's live rate list as a price calculator. What is picked here is carried into the order page. */
export function Rates({ services, type: picked, onType, orderHref }: {
  services: SiteService[]; type: string | null; onType: (type: string) => void; orderHref: string;
}) {
  const types = useMemo(() => SERVICE_TYPES.filter((t) => services.some((s) => s.service_type === t)), [services]);
  const type = picked ?? types[0] ?? "";
  const [qty, setQty] = useState<Record<string, number>>({});

  // Lists differ in length, which moves the scroll-driven sections below.
  useEffect(() => ScrollTrigger.refresh(), [type]);

  const chosen = services.filter((s) => qty[s.id]);
  const count = chosen.reduce((n, s) => n + qty[s.id], 0);
  const total = chosen.reduce((n, s) => n + qty[s.id] * s.price, 0);
  const href = count ? `${orderHref}?items=${chosen.map((s) => `${encodeURIComponent(s.id)}:${qty[s.id]}`).join(",")}` : orderHref;
  const change = (id: string, d: number) => setQty((q) => ({ ...q, [id]: Math.min(99, Math.max(0, (q[id] ?? 0) + d)) }));

  return (
    <section id="rates" className="ws-rates">
      <Glass className="ws-rates-glass" radius={36} bezel={30} strength={70}>
        <h2>Know the price before you book</h2>
        {types.length === 0 ? (
          <p className="ws-rates-none">The price list is being updated. Book a pickup and the shop will confirm the price with you.</p>
        ) : (
          <>
            <div className="ws-tabs" role="group" aria-label="Service">
              {types.map((t) => <button key={t} type="button" aria-pressed={t === type} onClick={() => onType(t)}>{t}</button>)}
            </div>
            <ul className="ws-items">
              {services.filter((s) => s.service_type === type).map((s) => {
                const n = qty[s.id] ?? 0;
                return (
                  <li key={s.id} data-on={n > 0 || undefined}>
                    <span className="ws-item-icon"><GarmentIcon name={s.item_name} iconName={s.icon_name} className="w-8 h-8" /></span>
                    <span className="ws-item-name">{s.item_name}<small>{formatCurrency(s.price)}</small></span>
                    <span className="ws-qty">
                      {n > 0 && (
                        <>
                          <button type="button" onClick={() => change(s.id, -1)} aria-label={`One less ${s.item_name}`}><Minus size={18} /></button>
                          <b>{n}</b>
                        </>
                      )}
                      <button type="button" onClick={() => change(s.id, 1)} aria-label={`Add ${s.item_name}`}><Plus size={18} /></button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="ws-total">
          <p aria-live="polite">
            {count ? <><b>{formatCurrency(total)}</b> for {count} {count === 1 ? "piece" : "pieces"}</> : "Add clothes to see your total"}
          </p>
          <Link className="ws-btn ws-btn-gold ws-btn-lg" href={href}>{count ? "Order these" : "Order a pickup"}</Link>
        </div>
      </Glass>
    </section>
  );
}
