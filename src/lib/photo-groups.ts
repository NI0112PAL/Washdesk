import { generateOrderDisplay } from "@/lib/utils";
import type { OrderPhoto, OrderStatus } from "@/lib/types/database";

/** An order (or a customer request that is not an order yet) with its bag photos. */
export interface PhotoOrder {
  id: string;
  shop_id: string;
  /** null = the photo was taken for a request, before the shop made the order. */
  order_number: number | null;
  order_status: OrderStatus | null;
  created_at: string;
  photos: OrderPhoto[];
}
export type PhotoEntry = PhotoOrder & { name: string; phone: string };
export interface CustomerPhotos {
  phone: string;
  name: string;
  orders: PhotoOrder[];
}
export interface PhotoPage {
  rows: CustomerPhotos[];
  total: number;
}

const lastPhoto = (o: PhotoOrder) => o.photos.reduce((max, p) => (p.created_at > max ? p.created_at : max), "");

/**
 * Bag photos customer by customer (a mobile number is one customer), the latest photo first.
 * Search takes a name or mobile number, which keeps all of that customer's orders, or an order number, which keeps that order.
 */
export function groupPhotos(entries: PhotoEntry[], search: string, offset: number, limit: number): PhotoPage {
  const q = search.trim().toLowerCase();
  const number = q.replace(/^wd-/, "");
  const found = q
    ? entries.filter((e) => e.name.toLowerCase().includes(q) || e.phone.includes(q) || (e.order_number !== null && (String(e.order_number) === number || generateOrderDisplay(e.order_number).toLowerCase() === q)))
    : entries;
  const byPhone = new Map<string, CustomerPhotos>();
  for (const { name, phone, ...order } of [...found].sort((a, b) => lastPhoto(b).localeCompare(lastPhoto(a)))) {
    const row = byPhone.get(phone);
    if (row) row.orders.push(order);
    else byPhone.set(phone, { phone, name, orders: [order] });
  }
  const rows = [...byPhone.values()];
  return { rows: rows.slice(offset, offset + limit), total: rows.length };
}
