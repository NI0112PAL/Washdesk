import { formatCurrency, formatDateShort, getTrackingUrl } from "@/lib/utils";
import { mapsLink, type LatLng } from "@/lib/delivery";
import type { Customer, Order, Store } from "@/lib/types/database";

export type NotifyType = "created" | "ready" | "update";

/** One place that writes the customer-facing WhatsApp text (used by API route and demo). */
export function buildOrderMessage(
  type: NotifyType,
  order: Order,
  customer: Pick<Customer, "name">,
  store: Pick<Store, "name" | "slug">
): string {
  const url = getTrackingUrl(store.slug, order);
  const name = customer.name || "Customer";
  if (type === "created") {
    return `Hi ${name}, aapka Order #${order.order_number} ${store.name} par register ho chuka hai! Total Bill: ${formatCurrency(order.total_amount)}, Advance: ${formatCurrency(order.advance_paid)}. Delivery: ${formatDateShort(order.delivery_date)}. Live progress update dekhne ke liye is link par click karein: ${url} . Dhanyawad!`;
  }
  if (type === "ready") {
    return `Hi ${name}, aapka Order #${order.order_number} READY hai pickup ke liye! Balance: ${formatCurrency(order.balance_amount)}. Track: ${url} . ${store.name}`;
  }
  return `Hi ${name}, Order #${order.order_number} update: Status is now ${order.order_status}. Track: ${url} . ${store.name}`;
}

export interface CustomerRequest {
  name: string;
  phone: string;
  address: string;
  pickup: boolean; // true = shop collects from home (and drops back), false = customer drops at shop
  note: string;
  lines: { name: string; service: string; qty: number; price: number }[];
  /** Pick & drop extras (only when pickup). deliveryFee null = shop confirms. */
  express?: boolean;
  location?: LatLng | null;
  distanceKm?: number | null;
  deliveryFee?: number | null;
  expressFee?: number;
  /** "YYYY-MM-DD" */
  wantedDate?: string;
  photoCount?: number;
  trackUrl?: string;
}

/** Birthday wish the shop can edit before sending. */
export function buildBirthdayMessage(customerName: string, storeName: string): string {
  return `Hi ${customerName}, ${storeName} ki taraf se aapko janamdin ki bahut bahut shubhkamnayein! 🎂 Aapke liye special birthday offer hai, agle order par zaroor batayein. Dhanyawad!`;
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
    pick ? `Please PICK UP & DROP at: ${r.address}` : `I will bring the clothes to the shop. Address: ${r.address}`,
    pick && r.location ? `Location: ${mapsLink(r.location)}` : null,
    pick && r.distanceKm != null ? `Distance: ${r.distanceKm} km` : null,
    r.wantedDate ? `Delivery date wanted: ${formatDateShort(r.wantedDate)}` : null,
    "",
    "Clothes:",
    ...rows,
    pick ? `Clothes total: ${formatCurrency(clothes)}` : null,
    pick ? `Delivery: ${deliveryFee === null ? "please confirm" : deliveryFee === 0 ? "FREE" : formatCurrency(deliveryFee)}` : null,
    expressFee > 0 ? `Fast pick & drop: ${formatCurrency(expressFee)}` : null,
    `Approx total: ${formatCurrency(total)}${pick && deliveryFee === null ? " + delivery" : ""}`,
    r.photoCount ? `Photos: ${r.photoCount} (in the WashDesk request)` : null,
    r.note ? `\nNote: ${r.note}` : null,
    r.trackUrl ? `\nTrack this order live: ${r.trackUrl}` : null,
  ];
  return lines
    .filter((x): x is string => x !== null)
    .join("\n")
    .trim();
}
