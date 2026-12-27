import type { Metadata, Viewport } from "next";
import { loadPublicStore } from "@/lib/data/public-store";
import { siteFonts } from "@/components/site/fonts";
import { OrderNotFound } from "../order-client";
import { PastOrdersClient } from "./past-orders-client";
import "../order.css";

interface PageProps {
  params: Promise<{ shopSlug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  return {
    title: data ? `${data.shop.name}: your orders` : "Your orders",
    robots: { index: false },
    manifest: data ? `/order/${encodeURIComponent(shopSlug)}/manifest.webmanifest` : undefined,
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b2250" };

export default async function PastOrdersPage({ params }: PageProps) {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  return <div className={siteFonts}>{data ? <PastOrdersClient data={data} /> : <OrderNotFound />}</div>;
}
