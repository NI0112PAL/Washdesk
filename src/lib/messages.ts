import { formatCurrency, formatDate, generateOrderDisplay, getPastOrdersUrl, getTrackingUrl } from "@/lib/utils";
import { mapsLink, type LatLng } from "@/lib/delivery";
import { formatDay } from "@/lib/order-dates";
import type { Customer, Order, Store } from "@/lib/types/database";

export type NotifyType = "created" | "ready" | "update";

/** One place that writes the customer-facing WhatsApp text (used by API route and demo). */
export function buildOrderMessage(
  type: NotifyType,
  order: Order,
  customer: Pick<Customer, "name">,
  store: Pick<Store, "name" | "slug">,
  /** Secret of the customer's "all my orders" link, added to the message of a new order. */
  ordersKey?: string
): string {
  const url = getTrackingUrl(store.slug, order);
  const name = customer.name || "Customer";
  if (type === "created") {
    return [
      `Hi ${name}, aapka order ${store.name} par register ho gaya hai.`,
      "",
      `Bill No.: ${generateOrderDisplay(order.order_number)}`,
      `Delivery: ${formatDate(order.delivery_date)}`,
      `Total: ${formatCurrency(order.total_amount)}`,
      `Advance: ${formatCurrency(order.advance_paid)}`,
      `Balance: ${formatCurrency(order.balance_amount)}`,
      "",
      "Bill (PDF / photo) aur order ka status yahan dekhein:",
      url,
      ...(ordersKey ? ["", "Aapke sabhi purane orders:", getPastOrdersUrl(store.slug, ordersKey)] : []),
      "",
      "Dhanyawad!",
    ].join("\n");
  }
  if (type === "ready") {
    return `Hi ${name}, aapka Order #${order.order_number} READY hai pickup ke liye! Balance: ${formatCurrency(order.balance_amount)}. Track: ${url} . ${store.name}`;
  }
  return `Hi ${name}, Order #${order.order_number} update: Status is now ${order.order_status}. Track: ${url} . ${store.name}`;
}

/** The shop sends a customer their private link, for example when they changed their phone. */
export function buildPastOrdersMessage(customerName: string, store: Pick<Store, "name" | "slug">, ordersKey: string): string {
  return [
    `Hi ${customerName || "Customer"}, ${store.name} par aapke sabhi orders, bill aur status yahan dekhein:`,
    getPastOrdersUrl(store.slug, ordersKey),
    "",
    "Yeh link sirf aapke liye hai, kisi aur ko na bhejein.",
  ].join("\n");
}

export interface CustomerRequest {
  name: string;
  phone: string;
  address: string; // home address, pick & drop only
  pickup: boolean; // true = shop collects from home (and drops back), false = customer drops at shop
  note: string;
  /** "YYYY-MM-DD": the day the customer wants the clothes back. */
  deliveryDate?: string;
  lines: { name: string; service: string; qty: number; price: number }[];
  /** Pick & drop extras (only when pickup). deliveryFee null = shop confirms. */
  express?: boolean;
  location?: LatLng | null;
  distanceKm?: number | null;
  deliveryFee?: number | null;
  expressFee?: number;
}

/** The message a customer sends TO the shop from the public order page. Kept plain so any staff can read it. */
export function buildCustomerRequestMessage(storeName: string, r: CustomerRequest): string {
  const clothes = r.lines.reduce((sum, l) => sum + l.qty * l.price, 0);
  const rows = r.lines.map((l) => `- ${l.qty} x ${l.name} (${l.service}) = ${formatCurrency(l.qty * l.price)}`);
  const pick = r.pickup;
  const expressFee = pick && r.express ? r.expressFee ?? 0 : 0;
  const deliveryFee = pick ? r.deliveryFee ?? null : 0;
  const total = clothes + (deliveryFee ?? 0) + expressFee;
  // null = line not used; "" = intended blank line.
  const lines: (string | null)[] = [
    `*New laundry order* - ${storeName}`,
    pick && r.express ? "*FAST PICK & DROP*" : null,
    "",
    `Name: ${r.name}`,
    `Phone: ${r.phone}`,
    pick ? `Please PICK UP & DROP at: ${r.address}` : "I will bring the clothes to the shop",
    pick && r.location ? `Location: ${mapsLink(r.location)}` : null,
    pick && r.distanceKm != null ? `Distance: ${r.distanceKm} km` : null,
    r.deliveryDate ? `Delivery date: ${formatDay(r.deliveryDate, "en", true)}` : null,
    "",
    "Clothes:",
    ...rows,
    pick ? `Clothes total: ${formatCurrency(clothes)}` : null,
    pick ? `Delivery: ${deliveryFee === null ? "please confirm" : deliveryFee === 0 ? "FREE" : formatCurrency(deliveryFee)}` : null,
    expressFee > 0 ? `Fast pick & drop: ${formatCurrency(expressFee)}` : null,
    `Approx total: ${formatCurrency(total)}${pick && deliveryFee === null ? " + delivery" : ""}`,
    r.note ? `\nNote: ${r.note}` : null,
  ];
  return lines
    .filter((x): x is string => x !== null)
    .join("\n")
    .trim();
}
