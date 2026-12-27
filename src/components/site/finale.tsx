"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Motion } from "./motion";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { mapsLink } from "@/lib/delivery";
import { getWhatsAppUrl } from "@/lib/utils";
import { Clip } from "./clip";
import { Glass } from "./glass";
import type { SiteShop } from "./site";

export function Finale({ shop, orderHref, motion }: { shop: SiteShop; orderHref: string; motion: Motion }) {
  const rootRef = useRef<HTMLElement>(null);
  const digits = shop.phone.replace(/\D/g, "");
  const hasPhone = digits.length >= 10;
  const directions = shop.location
    ? mapsLink(shop.location)
    : shop.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}` : "";

  useEffect(() => {
    const root = rootRef.current;
    if (!root || motion !== "full") return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(".ws-final-line", { scaleX: 0.55 }, {
        scaleX: 1, ease: "none", scrollTrigger: { trigger: root, start: "top 75%", end: "top 5%", scrub: true },
      });
      gsap.fromTo(".ws-final-bg", { yPercent: -12 }, {
        yPercent: 6, ease: "none", scrollTrigger: { trigger: root, start: "top bottom", end: "bottom bottom", scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, [motion]);

  return (
    <section ref={rootRef} className="ws-final">
      <Clip motion={motion} name="finale" className="ws-final-bg" />
      <h2>
        <span className="ws-final-line">Your clothes.</span>
        <span className="ws-final-line">Our problem.</span>
      </h2>
      <Glass className="ws-final-glass" radius={44}>
        <Link className="ws-btn ws-btn-gold ws-btn-xl" href={orderHref}>Order a pickup</Link>
        <address>
          <strong>{shop.name}</strong>
          {shop.address && <span>{shop.address}</span>}
        </address>
        <div className="ws-contact">
          {hasPhone && <a href={`tel:+91${digits.slice(-10)}`}><Phone size={20} /> Call</a>}
          {hasPhone && <a href={getWhatsAppUrl(shop.phone, `Hello ${shop.name}`)}><MessageCircle size={20} /> WhatsApp</a>}
          {directions && <a href={directions} target="_blank" rel="noopener noreferrer"><MapPin size={20} /> Directions</a>}
        </div>
      </Glass>
      <footer>
        <span>© {new Date().getFullYear()} {shop.name}</span>
        <Link href={`${orderHref}/my`}>My orders</Link>
        <Link href="/login">Shop staff sign in</Link>
        <Link href="/">WashDesk for shop owners</Link>
      </footer>
    </section>
  );
}
