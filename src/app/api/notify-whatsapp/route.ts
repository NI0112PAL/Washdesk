import { NextRequest, NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  createServiceClient,
} from "@/lib/supabase/server";
import { formatCurrency, getTrackingUrl, getWhatsAppUrl } from "@/lib/utils";
import { buildOrderMessage } from "@/lib/messages";
import type { Order, Store as Shop, Customer } from "@/lib/types/database";

const TYPES = ["created", "ready", "update"] as const;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    const type = TYPES.includes(body.type) ? (body.type as (typeof TYPES)[number]) : "update";

    if (!orderId) {
      return NextResponse.json({ error: "Missing orderId" }, { status: 400 });
    }

    // Must be a logged-in user.
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // RLS on the user's own client decides whether this order is theirs.
    const { data: order } = await supabase
      .from("orders")
      .select("*, customer:customers(*)")
      .eq("id", orderId)
      .single();

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const typedOrder = order as Order;

    const { data: shop } = await supabase
      .from("shops")
      .select("*")
      .eq("id", typedOrder.shop_id)
      .single();

    if (!shop) {
      return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    }

    const typedShop = shop as Shop;
    const customer = typedOrder.customer as Customer;
    const trackingUrl = getTrackingUrl(typedShop.slug, typedOrder);
    const message = buildOrderMessage(type, typedOrder, customer, typedShop);

    // The API key lives in store_secrets (service role only).
    if (typedShop.whatsapp_enabled) {
      const service = createServiceClient();
      const { data: secret } = service
        ? await service
            .from("store_secrets")
            .select("whatsapp_api_key")
            .eq("shop_id", typedShop.id)
            .single()
        : { data: null };
      const apiKey = (secret as { whatsapp_api_key: string | null } | null)
        ?.whatsapp_api_key;

      if (apiKey) {
        try {
          const apiResponse = await fetch(
            "https://backend.aisensy.com/campaign/t1/api/v2",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                apiKey,
                campaignName: `washdesk_${type}`,
                destination: customer.phone.startsWith("91")
                  ? customer.phone
                  : `91${customer.phone}`,
                userName: customer.name,
                templateParams: [
                  customer.name,
                  String(typedOrder.order_number),
                  formatCurrency(typedOrder.total_amount),
                  formatCurrency(typedOrder.advance_paid),
                  trackingUrl,
                ],
              }),
            }
          );

          if (apiResponse.ok) {
            return NextResponse.json({
              success: true,
              method: "api",
              message: "WhatsApp notification sent via API",
            });
          }
        } catch (apiError) {
          console.error("WhatsApp API failed:", apiError);
        }
      }
    }

    // Fallback: wa.me URL for browser-based sending
    return NextResponse.json({
      success: true,
      method: "fallback",
      waUrl: getWhatsAppUrl(customer.phone, message),
      message,
      phone: customer.phone,
    });
  } catch (error) {
    console.error("Notification error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
