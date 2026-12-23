import { NextRequest, NextResponse } from "next/server";
import { DEMO_TRACKING_ORDERS, isMongoConfigured } from "@/lib/demo-data";
import { connectDB } from "@/lib/mongodb/connection";
import { Store, Order } from "@/lib/mongodb/models";
import type { TrackingPayload } from "@/lib/types/database";

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("slug") ?? "";
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!slug || !token || slug.length > 80 || token.length > 80) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  let order: TrackingPayload["order"] = null;
  if (!isMongoConfigured()) {
    if (slug === "demo") {
      const o = DEMO_TRACKING_ORDERS.find((x) => String(x.order_number) === token) ?? DEMO_TRACKING_ORDERS[0];
      order = { ...o, customer_name: o.customer?.name ?? "" };
    }
  } else {
    await connectDB();
    const store = await Store.findOne({ slug }).lean();
    if (store) {
      const o = await Order.findOne({ shop_id: store._id, public_token: token }).populate("customer_id").lean();
      if (o) {
        const c = o.customer_id as Record<string, unknown> | null;
        order = {
          order_number: o.order_number,
          items: o.items,
          total_amount: o.total_amount,
          advance_paid: o.advance_paid,
          balance_amount: o.balance_amount,
          payment_status: o.payment_status,
          order_status: o.order_status,
          delivery_date: o.delivery_date,
          created_at: o.created_at instanceof Date ? o.created_at.toISOString() : String(o.created_at),
          customer_name: c && c.name ? String(c.name) : "",
        };
      }
    }
  }
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(
    {
      order_number: order.order_number,
      order_status: order.order_status,
      payment_status: order.payment_status,
      balance_amount: order.balance_amount,
      delivery_date: order.delivery_date,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
