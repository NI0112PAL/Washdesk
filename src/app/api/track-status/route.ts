import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DEMO_TRACKING_ORDERS, isSupabaseConfigured } from "@/lib/demo-data";
import type { TrackingPayload } from "@/lib/types/database";

/**
 * Live status of one order for the customer app's "Your orders" list.
 * Same data and same secret (the tracking token) as the public /track page, in a small JSON shape.
 */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("slug") ?? "";
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!slug || !token || slug.length > 80 || token.length > 80) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  let order: TrackingPayload["order"] = null;
  if (!isSupabaseConfigured()) {
    if (slug === "demo") {
      // Mirrors the /track page: unknown demo tokens fall back to the first sample order.
      const o = DEMO_TRACKING_ORDERS.find((x) => String(x.order_number) === token) ?? DEMO_TRACKING_ORDERS[0];
      order = { ...o, customer_name: o.customer?.name ?? "" };
    }
  } else {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase.rpc("get_tracking_order", { p_slug: slug, p_token: token });
    order = (data as TrackingPayload | null)?.order ?? null;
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
