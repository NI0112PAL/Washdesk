import { loadPublicStore } from "@/lib/data/public-store";
import { shortShopName } from "@/lib/utils";

/**
 * Per-shop manifest so a CUSTOMER who saves the ordering page to their home screen gets that shop's
 * "order laundry" app (opens on /order/<slug>), not the staff app.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ shopSlug: string }> }) {
  const { shopSlug } = await params;
  const data = await loadPublicStore(shopSlug);
  if (!data) return new Response("Not found", { status: 404 });

  const name = data.shop.name;
  const base = `/order/${encodeURIComponent(shopSlug)}`;
  return Response.json(
    {
      id: base,
      name,
      short_name: shortShopName(name),
      description: `Order laundry & dry cleaning pickup from ${name}.`,
      start_url: base,
      scope: base,
      display: "standalone",
      background_color: "#0B1D38",
      theme_color: "#0B1D38",
      categories: ["lifestyle", "shopping"],
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } }
  );
}
