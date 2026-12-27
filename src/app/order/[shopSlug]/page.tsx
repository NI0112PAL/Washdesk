import type { Metadata, Viewport } from "next";
import { loadPublicStore } from "@/lib/data/public-store";
import { shortShopName } from "@/lib/utils";
import { siteFonts } from "@/components/site/fonts";
import { OrderClient, OrderNotFound } from "./order-client";
import "./order.css";

interface PageProps {
  params: Promise<{ shopSlug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  return {
    title: data ? `${data.shop.name} — Order` : "Order",
    manifest: data ? `/order/${encodeURIComponent(shopSlug)}/manifest.webmanifest` : undefined,
    appleWebApp: data ? { capable: true, title: shortShopName(data.shop.name), statusBarStyle: "default" } : undefined,
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b2250" };

export default async function OrderPage({ params }: PageProps) {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  return (
    <div className={siteFonts}>
      {data ? <OrderClient shop={data.shop} services={data.services} /> : <OrderNotFound />}
    </div>
  );
}
