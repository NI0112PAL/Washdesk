import { DEMO_PUBLIC_SERVICES, DEMO_TRACKING_STORE, isMongoConfigured } from "@/lib/demo-data";
import { connectDB } from "@/lib/mongodb/connection";
import { Store, ServiceItem } from "@/lib/mongodb/models";
import type { PublicStorePayload } from "@/lib/types/database";

export async function loadPublicStore(slug: string): Promise<PublicStorePayload | null> {
  if (!isMongoConfigured()) {
    if (slug !== "demo") return null;
    const { name, slug: s, logo_url, address, phone } = DEMO_TRACKING_STORE;
    return { shop: { name, slug: s, logo_url, address, phone }, services: DEMO_PUBLIC_SERVICES };
  }
  await connectDB();
  const store = await Store.findOne({ slug }).lean();
  if (!store) return null;
  const services = await ServiceItem.find({ shop_id: store._id }).lean();
  return {
    shop: { name: store.name, slug: store.slug, logo_url: store.logo_url, address: store.address, phone: store.phone },
    services: services.map((s) => ({
      id: String(s._id),
      item_name: s.item_name,
      service_type: s.service_type,
      price: s.price,
      icon_name: s.icon_name,
    })),
  };
}
