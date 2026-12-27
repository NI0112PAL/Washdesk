import { NextRequest, NextResponse } from "next/server";
import { isMongoConfigured } from "@/lib/demo-data";
import { findStoreBySlug } from "@/lib/data/public-store";
import { Customer, Order, OrderRequest, Store } from "@/lib/mongodb/models";
import type { PastOrders } from "@/lib/types/database";

const MAX_ORDERS = 500;
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d));

/**
 * Everything a customer has ordered from this business, at any branch, also what staff made at the counter.
 * Only for the secret of their private link: a phone number alone must never open this, anyone can type one.
 */
export async function POST(request: NextRequest) {
  try {
    const { slug, key } = await request.json().catch(() => ({}));
    if (typeof slug !== "string" || !slug || slug.length > 80 || typeof key !== "string" || !/^[a-f0-9]{32}$/.test(key)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const store = isMongoConfigured() ? await findStoreBySlug(slug) : null;
    const customer = store && (await Customer.findOne({ orders_key: key, org_id: store.org_id }).lean());
    if (!customer) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const stores = await Store.find({ org_id: customer.org_id }).select("name slug").lean();
    const shopIds = stores.map((s) => s._id);
    const [orders, requests] = await Promise.all([
      Order.find({ customer_id: customer._id, shop_id: { $in: shopIds } }).sort({ created_at: -1 }).limit(MAX_ORDERS).lean(),
      OrderRequest.find({ shop_id: { $in: shopIds }, phone: customer.phone, status: "new" }).sort({ created_at: -1 }).limit(20).lean(),
    ]);
    const body: PastOrders = {
      name: customer.name,
      orders: orders.map((o) => {
        const branch = stores.find((s) => String(s._id) === String(o.shop_id))!;
        return {
          token: o.public_token, slug: branch.slug, shop: branch.name,
          order_number: o.order_number, order_status: o.order_status,
          items: o.items.map((i: PastOrders["orders"][number]["items"][number]) => ({ item_name: i.item_name, service_type: i.service_type, qty: i.qty, price: i.price })),
          total_amount: o.total_amount, balance_amount: o.balance_amount,
          delivery_date: o.delivery_date, created_at: iso(o.created_at),
        };
      }),
      requests: requests.map((r) => ({
        id: String(r._id), items: r.items, total: r.est_total + (r.delivery_fee ?? 0) + (r.express_fee ?? 0), created_at: iso(r.created_at),
      })),
    };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Past orders failed:", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
