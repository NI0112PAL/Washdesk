import { formatCurrency, getTrackingUrl } from "@/lib/utils";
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
    return `Hi ${name}, aapka Order #${order.order_number} ${store.name} par register ho chuka hai! Total Bill: ${formatCurrency(order.total_amount)}, Advance: ${formatCurrency(order.advance_paid)}. Live progress update dekhne ke liye is link par click karein: ${url} . Dhanyawad!`;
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
  pickup: boolean; // true = shop collects from home, false = customer drops at shop
  note: string;
  lines: { name: string; service: string; qty: number; price: number }[];
}

/** The message a customer sends TO the shop from the public order page. Kept plain so any staff can read it. */
export function buildCustomerRequestMessage(storeName: string, r: CustomerRequest): string {
  const total = r.lines.reduce((sum, l) => sum + l.qty * l.price, 0);
  const rows = r.lines.map((l) => `- ${l.qty} x ${l.name} (${l.service}) = ${formatCurrency(l.qty * l.price)}`);
  return [
    `*New laundry order* - ${storeName}`,
    "",
    `Name: ${r.name}`,
    `Phone: ${r.phone}`,
    r.pickup ? `Please PICK UP from: ${r.address}` : `I will bring the clothes to the shop. Address: ${r.address}`,
    "",
    "Clothes:",
    ...rows,
    `Approx total: ${formatCurrency(total)}`,
    r.note ? `\nNote: ${r.note}` : "",
  ]
    .filter((x, i, a) => !(x === "" && a[i - 1] === ""))
    .join("\n")
    .trim();
}
