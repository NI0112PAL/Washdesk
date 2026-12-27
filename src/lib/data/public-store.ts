import { DEMO_PUBLIC_SERVICES, DEMO_TRACKING_STORE, isMongoConfigured } from "@/lib/demo-data";
import { connectDB } from "@/lib/mongodb/connection";
import { Store, ServiceItem } from "@/lib/mongodb/models";
import type { PublicStorePayload } from "@/lib/types/database";
import { deliverySettings, storeLocation } from "@/lib/delivery";

function demoPublicStore(): PublicStorePayload {
  const { name, slug, logo_url, address, phone } = DEMO_TRACKING_STORE;
  const delivery = deliverySettings(DEMO_TRACKING_STORE.delivery);
  return { sample: true, shop: { name, slug, logo_url, address, phone, location: storeLocation(DEMO_TRACKING_STORE), delivery }, services: DEMO_PUBLIC_SERVICES };
}

/** How long the "demo" shop waits for the database before showing the built-in sample (the driver waits 30 s). */
const DEMO_DB_WAIT_MS = 4000;

/**
 * Finds a shop by its public slug. The "demo" shop is shown to clients, so for it a database that is down or slow
 * gives null (callers then show the built-in sample) instead of an error or a 30-second wait.
 */
export async function findStoreBySlug(slug: string) {
  const lookup = connectDB().then(() => Store.findOne({ slug }).lean());
  if (slug !== "demo") return lookup;
  lookup.catch(() => {}); // a failure after the wait below is expected: don't report it as unhandled
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([lookup, new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), DEMO_DB_WAIT_MS); })]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadPublicStore(slug: string): Promise<PublicStorePayload | null> {
  if (!isMongoConfigured()) return slug === "demo" ? demoPublicStore() : null;
  const store = await findStoreBySlug(slug);
  // The landing page links to /order/demo: keep it working even when no real shop uses the "demo" slug.
  if (!store) return slug === "demo" ? demoPublicStore() : null;
  const services = await ServiceItem.find({ shop_id: store._id }).lean();
  return {
    shop: {
      name: store.name, slug: store.slug, logo_url: store.logo_url, address: store.address, phone: store.phone,
      location: storeLocation(store), delivery: deliverySettings(store.delivery),
    },
    services: services.map((s) => ({
      id: String(s._id),
      item_name: s.item_name,
      service_type: s.service_type,
      price: s.price,
      icon_name: s.icon_name,
    })),
  };
}
