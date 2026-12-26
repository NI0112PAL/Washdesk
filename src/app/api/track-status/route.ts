import { NextRequest, NextResponse } from "next/server";
import { loadTracked } from "@/lib/data/tracking";

/** Live status for "Your orders" in the customer app. */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("slug") ?? "";
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!slug || !token || slug.length > 80 || token.length > 80) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const { order, pending } = await loadTracked(slug, token);
  if (!order && !pending) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(
    order
      ? {
          order_number: order.order_number,
          order_status: order.order_status,
          payment_status: order.payment_status,
          balance_amount: order.balance_amount,
          delivery_date: order.delivery_date,
        }
      : { order_number: null, order_status: pending!.status === "dismissed" ? "Declined" : "Requested", delivery_date: pending!.wanted_date ?? "" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
