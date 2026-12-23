import type { Metadata } from "next";
import { loadPublicStore } from "@/lib/data/public-store";
import { shortShopName } from "@/lib/utils";
import { OrderClient, OrderNotFound } from "./order-client";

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

export default async function OrderPage({ params }: PageProps) {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  if (!data) return <OrderNotFound />;
  return <OrderClient shop={data.shop} services={data.services} />;
}
