"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import type { PublicStorePayload } from "@/lib/types/database";
import { usePublicShop } from "@/lib/data/use-public-shop";
import { AppSection } from "./app-section";
import { Distance } from "./distance";
import { Finale } from "./finale";
import { Glass } from "./glass";
import { Journey } from "./journey";
import { readMotion, saveMotion, type Motion } from "./motion";
import { Rail } from "./rail";
import { Rates } from "./rates";
import { Stain } from "./stain";
import { ThreadCursor } from "./thread-cursor";

export type SiteShop = PublicStorePayload["shop"];
export type SiteService = PublicStorePayload["services"][number];

/** Public website a shop shows its customers. Separate look from the app; ordering happens on /order/<slug>. */
export function CustomerSite({ data }: { data: PublicStorePayload }) {
  const { shop, services } = usePublicShop(data);
  const orderHref = `/order/${encodeURIComponent(shop.slug)}`;
  const [serviceType, setServiceType] = useState<string | null>(null);
  const [past, setPast] = useState(false); // past the hero: show the phone order bar

  const [motion, setMotion] = useState<Motion | null>(null); // unknown until the browser has been asked

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot know this visitor's setting
  useEffect(() => setMotion(readMotion()), []);
  const toggleMotion = () => {
    const next = motion === "full" ? "still" : "full";
    saveMotion(next);
    setMotion(next);
  };
  const m = motion ?? "still";

  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > window.innerHeight * 0.8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const pickService = (type: string) => {
    setServiceType(type);
    document.getElementById("rates")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="ws" data-motion={m}>
      <a className="ws-skip" href="#services">Skip to services</a>
      <ThreadCursor motion={m} />

      <header className="ws-nav" data-past={past || undefined}>
        <Glass className="ws-nav-glass" radius={30}>
          <a className="ws-brand" href="#top" aria-label="WashDesk, back to top">
            <Image src="/logo-icon.png" alt="" width={36} height={36} priority />
            <span>Wash<b>Desk</b></span>
          </a>
          <nav aria-label="Main">
            <a href="#services">Services</a>
            <a href="#rates">Prices</a>
            <a href="#pickup">Pickup</a>
            <a href="#app">App</a>
            <Link href={`${orderHref}/my`}>My orders</Link>
          </nav>
          <Link className="ws-btn ws-btn-gold" href={orderHref}>Order a pickup</Link>
        </Glass>
      </header>

      <main id="top">
        <Journey motion={m} orderHref={orderHref} />
        <Rail motion={m} services={services} onPick={pickService} />
        <Stain orderHref={orderHref} />
        <Rates services={services} type={serviceType} onType={setServiceType} orderHref={orderHref} />
        <Distance rules={shop.delivery} motion={m} orderHref={orderHref} />
        <AppSection motion={m} orderHref={orderHref} />
        <Finale shop={shop} motion={m} orderHref={orderHref} />
      </main>

      {motion && (
        <button type="button" className="ws-motion" onClick={toggleMotion} aria-label={motion === "full" ? "Pause motion" : motion === "calm" ? "Turn on full motion" : "Play motion"}>
          {motion === "full" ? <Pause size={18} /> : <><Play size={18} /> <span>{motion === "calm" ? "Turn on full motion" : "Play motion"}</span></>}
        </button>
      )}

      <div className="ws-bar" data-on={past || undefined}>
        <Link className="ws-btn ws-btn-gold" href={orderHref} tabIndex={past ? undefined : -1}>Order a pickup</Link>
      </div>
    </div>
  );
}
