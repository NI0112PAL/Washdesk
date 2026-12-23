import { DEMO_PUBLIC_SERVICES, DEMO_TRACKING_STORE, isMongoConfigured } from "@/lib/demo-data";
import { connectDB } from "@/lib/mongodb/connection";
import { Store, ServiceItem } from "@/lib/mongodb/models";
import type { PublicStorePayload } from "@/lib/types/database";
import { deliverySettings, storeLocation } from "@/lib/delivery";

function demoPublicStore(): PublicStorePayload {
  const { name, slug, logo_url, address, phone } = DEMO_TRACKING_STORE;
  const delivery = deliverySettings(DEMO_TRACKING_STORE.delivery);
  return { shop: { name, slug, logo_url, address, phone, location: storeLocation(DEMO_TRACKING_STORE), delivery }, services: DEMO_PUBLIC_SERVICES };
}

export async function loadPublicStore(slug: string): Promise<PublicStorePayload | null> {
  if (!isMongoConfigured()) return slug === "demo" ? demoPublicStore() : null;
  await connectDB();
  const store = await Store.findOne({ slug }).lean();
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
