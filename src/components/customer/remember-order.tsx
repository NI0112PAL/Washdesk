"use client";

import { useEffect } from "react";
import { saveTracking } from "@/lib/customer-history";

/** Renders nothing. Remembers an opened tracking link so it shows up under "Your orders" in the customer app. */
export function RememberOrder({
  slug,
  token,
  shopName,
  orderNumber,
  status,
}: {
  slug: string;
  token: string;
  shopName: string;
  orderNumber: number;
  status: string;
}) {
  useEffect(() => {
    saveTracking({ kind: "track", slug, token, shop: shopName, orderNumber, status, at: new Date().toISOString() });
  }, [slug, token, shopName, orderNumber, status]);
  return null;
}
