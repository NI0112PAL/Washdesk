import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Anybody, Instrument_Sans } from "next/font/google";
import { loadPublicStore } from "@/lib/data/public-store";
import { shortShopName } from "@/lib/utils";
import { CustomerSite } from "@/components/site/site";
import "./site.css";

/** Stretchy display face: headlines widen as they scroll, like cloth being pulled flat. */
const display = Anybody({ subsets: ["latin"], axes: ["wdth"], variable: "--font-ws-display", display: "swap" });
const text = Instrument_Sans({ subsets: ["latin"], variable: "--font-ws-text", display: "swap" });

interface PageProps {
  params: Promise<{ shopSlug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  if (!data) return { title: "Shop not found" };
  const title = `${data.shop.name}: laundry, dry cleaning and ironing with home pickup`;
  const description = "Order a pickup online. Clothes washed, dry cleaned, pressed and folded, with prices shown before you book.";
  return {
    title,
    description,
    // Saving this page to the home screen installs the shop's ordering app, not the staff app.
    manifest: `/order/${encodeURIComponent(shopSlug)}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: shortShopName(data.shop.name), statusBarStyle: "default" },
    openGraph: { title, description, images: ["/site/story/hero.jpg"] },
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2f6fb5" };

export default async function ShopSitePage({ params }: PageProps) {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  if (!data) notFound();
  return (
    <div className={`${display.variable} ${text.variable}`}>
      <CustomerSite shop={data.shop} services={data.services} />
    </div>
  );
}
