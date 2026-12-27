"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui";
import { DEMO_TRACKING_ORDERS, DEMO_TRACKING_STORE } from "@/lib/demo-data";
import type { Locale } from "@/lib/i18n/translations";
import type { Order, OrderPhoto, Shop } from "@/lib/types/database";
import { TrackingView } from "./tracking-view";

interface Found { store: Shop; order: Order; photos: OrderPhoto[] }

/**
 * Tracking page of the demo shop. Demo orders are kept in the browser that made them, so the real order shows
 * there; on any other device the built-in sample order stands in for it.
 */
export function DemoTracking({ token, locale }: { token: string; locale: Locale }) {
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    let cancelled = false;
    const sample = (): Found => ({
      store: DEMO_TRACKING_STORE,
      order: DEMO_TRACKING_ORDERS.find((o) => String(o.order_number) === token) ?? DEMO_TRACKING_ORDERS[0],
      photos: [],
    });
    import("@/lib/data/demo-repo")
      .then((m) => m.findDemoTracking(token) ?? sample())
      .catch(sample)
      .then((f) => !cancelled && setFound(f));
    return () => { cancelled = true; };
  }, [token]);

  if (!found) return <div className="min-h-screen bg-backdrop flex items-center justify-center"><Spinner className="w-8 h-8" /></div>;
  return <TrackingView shopSlug="demo" token={token} shop={found.store} order={found.order} photos={found.photos} locale={locale} />;
}
