import type { MetadataRoute } from "next";

/**
 * Web app manifest for the shop-staff app ("Add to Home screen" / "Install app").
 * Opens straight on the dashboard; the proxy sends signed-out visitors to /login.
 * Customer ordering pages link their own per-shop manifest instead (see order/[shopSlug]/manifest.webmanifest).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "WashDesk — Laundry & Dry Cleaning",
    short_name: "WashDesk",
    description: "Fast billing, order tracking, payments and customer ordering for laundries and dry cleaners.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#0B1D38",
    theme_color: "#0B1D38",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New order", short_name: "New order", url: "/orders/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Orders", short_name: "Orders", url: "/orders", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Customer requests", short_name: "Requests", url: "/requests", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
    ],
  };
}
