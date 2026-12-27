import { NextRequest, NextResponse } from "next/server";
import { AccessError, assertStore, errorResponse, isId, requireUser } from "@/lib/access";
import { Order, Store, Customer } from "@/lib/mongodb/models";
import { formatCurrency, getTrackingUrl, getWhatsAppUrl } from "@/lib/utils";
import { buildOrderMessage } from "@/lib/messages";
import { ensureOrdersKey } from "@/lib/customer-key";
import type { Order as OrderType, Store as StoreType, Customer as CustomerType } from "@/lib/types/database";

const TYPES = ["created", "ready", "update"] as const;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    const type = TYPES.includes(body.type) ? (body.type as (typeof TYPES)[number]) : "update";
    if (!isId(orderId)) return NextResponse.json({ error: "Missing orderId" }, { status: 400 });

    const a = await requireUser();
    const order = await Order.findById(orderId).lean();
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    await assertStore(a, String(order.shop_id), "orders.view");

    const store = await Store.findById(order.shop_id).lean();
    if (!store) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

    const customer = await Customer.findById(order.customer_id).lean();
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    const typedOrder: OrderType = {
      id: String(order._id), shop_id: String(order.shop_id), order_number: order.order_number,
      public_token: order.public_token, customer_id: String(order.customer_id), items: order.items,
      total_amount: order.total_amount, advance_paid: order.advance_paid, balance_amount: order.balance_amount,
      payment_status: order.payment_status, order_status: order.order_status, delivery_date: order.delivery_date,
      created_at: order.created_at instanceof Date ? order.created_at.toISOString() : String(order.created_at),
    };
    const typedStore: StoreType = {
      id: String(store._id), org_id: String(store.org_id), code: store.code, name: store.name, slug: store.slug,
      logo_url: store.logo_url, phone: store.phone, address: store.address, upi_id: store.upi_id,
      whatsapp_enabled: store.whatsapp_enabled, whatsapp_provider: store.whatsapp_provider,
      created_at: store.created_at instanceof Date ? store.created_at.toISOString() : String(store.created_at),
    };
    const typedCustomer: CustomerType = {
      id: String(customer._id), org_id: String(customer.org_id), shop_id: String(customer.shop_id),
      phone: customer.phone, name: customer.name, address: customer.address || "",
    };

    const trackingUrl = getTrackingUrl(typedStore.slug, typedOrder);
    const message = buildOrderMessage(type, typedOrder, typedCustomer, typedStore, type === "created" ? await ensureOrdersKey(typedCustomer.id) : undefined);

    if (store.whatsapp_enabled && store.whatsapp_api_key) {
      try {
        const apiResponse = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey: store.whatsapp_api_key,
            campaignName: `washdesk_${type}`,
            destination: typedCustomer.phone.startsWith("91") ? typedCustomer.phone : `91${typedCustomer.phone}`,
            userName: typedCustomer.name,
            templateParams: [typedCustomer.name, String(typedOrder.order_number), formatCurrency(typedOrder.total_amount), formatCurrency(typedOrder.advance_paid), trackingUrl],
          }),
        });
        if (apiResponse.ok) {
          return NextResponse.json({ success: true, method: "api" });
        }
      } catch (apiError) {
        console.error("WhatsApp API failed:", apiError);
      }
    }

    return NextResponse.json({ success: true, method: "fallback", waUrl: getWhatsAppUrl(typedCustomer.phone, message), message, phone: typedCustomer.phone });
  } catch (error) {
    if (error instanceof AccessError) return errorResponse(error);
    console.error("Notification error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
