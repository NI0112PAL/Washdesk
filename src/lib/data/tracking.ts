import { DEMO_TRACKING_ORDERS, DEMO_TRACKING_STORE, isMongoConfigured } from "@/lib/demo-data";
import { findDemoTracking } from "@/lib/data/demo-requests";
import { findStoreBySlug } from "@/lib/data/public-store";
import { orderDeliveryOut } from "@/lib/delivery";
import { Customer, Order as OrderModel, OrderPhoto as PhotoModel, OrderRequest as RequestModel } from "@/lib/mongodb/models";
import { photoUrl } from "@/lib/photos";
import type { Order, OrderPhoto, OrderRequest, Store } from "@/lib/types/database";

/** A request the shop has not made into an order yet (or has declined). */
export type PendingOrder = Pick<OrderRequest, "name" | "items" | "est_total" | "delivery_fee" | "express_fee" | "wanted_date" | "status" | "created_at">;

export interface Tracked {
  shop: Store | null;
  order: Order | null;
  pending: PendingOrder | null;
  photos: OrderPhoto[];
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d));

/**
 * What a tracking link shows. The link works from the moment the customer sends the order: first the waiting
 * request, then (same token) the real order the shop made from it.
 */
export async function loadTracked(slug: string, token: string): Promise<Tracked> {
  // No MongoDB, or no real shop with the "demo" slug: show the built-in sample.
  const store = isMongoConfigured() ? await findStoreBySlug(slug) : null; // null for "demo" when the database is down
  if (!store) {
    if (slug !== "demo") return { shop: null, order: null, pending: null, photos: [] };
    const demo = findDemoTracking(token);
    if (demo) return { shop: DEMO_TRACKING_STORE, ...demo };
    // A real-looking token the demo inbox has forgotten: "not found", never someone else's sample order.
    const order = /^[a-f0-9]{32}$/.test(token) ? null : DEMO_TRACKING_ORDERS.find((o) => String(o.order_number) === token) ?? DEMO_TRACKING_ORDERS[0];
    return { shop: DEMO_TRACKING_STORE, order, pending: null, photos: [] };
  }

  const shop: Store = {
    id: String(store._id), org_id: String(store.org_id), code: store.code, name: store.name, slug: store.slug,
    logo_url: store.logo_url, phone: store.phone, address: store.address, upi_id: store.upi_id,
    whatsapp_enabled: store.whatsapp_enabled, whatsapp_provider: store.whatsapp_provider, created_at: iso(store.created_at),
  };

  let o = await OrderModel.findOne({ shop_id: store._id, public_token: token }).lean();
  const request = o ? null : await RequestModel.findOne({ shop_id: store._id, public_token: token }).lean();
  // The shop may have made the order in another of its stores.
  if (!o && request?.order_id) o = await OrderModel.findById(request.order_id).lean();
  if (!o && !request) return { shop, order: null, pending: null, photos: [] };

  const [customer, photoDocs] = await Promise.all([
    o ? Customer.findById(o.customer_id).lean() : null,
    PhotoModel.find(o ? { order_id: o._id } : { request_id: request!._id }).select("stage created_at").sort({ created_at: 1 }).lean(),
  ]);
  const photos: OrderPhoto[] = photoDocs.map((p) => ({ id: String(p._id), stage: p.stage, url: photoUrl(String(p._id), token), created_at: iso(p.created_at) }));

  if (!o) {
    const r = request!;
    return {
      shop, order: null, photos,
      pending: {
        name: r.name,
        items: r.items.map((i: OrderRequest["items"][number]) => ({ service_id: i.service_id, item_name: i.item_name, service_type: i.service_type, qty: i.qty, price: i.price })),
        est_total: r.est_total, delivery_fee: r.delivery_fee, express_fee: r.express_fee, wanted_date: r.wanted_date ?? null,
        status: r.status, created_at: iso(r.created_at),
      },
    };
  }
  return {
    shop, pending: null, photos,
    order: {
      id: String(o._id), shop_id: String(o.shop_id), order_number: o.order_number, public_token: o.public_token,
      customer_id: String(o.customer_id), items: o.items, total_amount: o.total_amount, advance_paid: o.advance_paid,
      balance_amount: o.balance_amount, payment_status: o.payment_status, order_status: o.order_status,
      delivery_date: o.delivery_date, ...orderDeliveryOut(o), created_at: iso(o.created_at),
      customer: customer
        ? { id: String(customer._id), org_id: String(customer.org_id), shop_id: String(customer.shop_id), phone: customer.phone, name: customer.name, address: customer.address || "" }
        : undefined,
    },
  };
}
