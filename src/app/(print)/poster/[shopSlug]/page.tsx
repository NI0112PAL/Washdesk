import { loadPublicStore } from "@/lib/data/public-store";
import { PosterClient } from "./poster-client";

export default async function PosterPage({ params }: { params: Promise<{ shopSlug: string }> }) {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  if (!data) return <p className="p-8 text-center text-xl">Shop not found</p>;
  return <PosterClient name={data.shop.name} slug={data.shop.slug} />;
}
