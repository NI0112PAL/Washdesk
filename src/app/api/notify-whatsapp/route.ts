import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  formatCurrency,
  getTrackingUrl,
  getWhatsAppUrl,
} from "@/lib/utils";
import type { Order, Shop, Customer } from "@/lib/types/database";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { orderId, shopId, type } = body;

    if (!orderId || !shopId) {
      return NextResponse.json(
        { error: "Missing orderId or shopId" },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();

    // Load order with customer
    const { data: order } = await supabase
      .from("orders")
      .select("*, customer:customers(*)")
      .eq("id", orderId)
      .single();

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Load shop
    const { data: shop } = await supabase
      .from("shops")
      .select("*")
      .eq("id", shopId)
      .single();

    if (!shop) {
      return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    }

    const typedOrder = order as Order;
    const typedShop = shop as Shop;
    const customer = typedOrder.customer as Customer;

    const trackingUrl = getTrackingUrl(typedShop.slug, typedOrder.order_number);

    // Build message based on type
    let message = "";
    if (type === "created") {
      message = `Hi ${customer.name}, aapka Order #${typedOrder.order_number} WashDesk par register ho chuka hai! Total Bill: ${formatCurrency(typedOrder.total_amount)}, Advance: ${formatCurrency(typedOrder.advance_paid)}. Live progress update dekhne ke liye is link par click karein: ${trackingUrl}. Dhanyawad!`;
    } else if (type === "ready") {
      message = `Hi ${customer.name}, aapka Order #${typedOrder.order_number} READY hai pickup ke liye! Balance: ${formatCurrency(typedOrder.balance_amount)}. Track: ${trackingUrl}. ${typedShop.name}`;
    } else {
      message = `Hi ${customer.name}, Order #${typedOrder.order_number} update: Status is now ${typedOrder.order_status}. Track: ${trackingUrl}. ${typedShop.name}`;
    }

    // Try WhatsApp API if key is configured
    if (typedShop.whatsapp_api_key) {
      try {
        // AiSensy or similar WhatsApp API provider
        const apiResponse = await fetch(
          "https://backend.aisensy.com/campaign/t1/api/v2",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              apiKey: typedShop.whatsapp_api_key,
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
        // Fall through to wa.me fallback
      }
    }

    // Fallback: Return wa.me URL for browser-based sending
    const waUrl = getWhatsAppUrl(customer.phone, message);

    return NextResponse.json({
      success: true,
      method: "fallback",
      waUrl,
      message,
      phone: customer.phone,
    });
  } catch (error) {
    console.error("Notification error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
