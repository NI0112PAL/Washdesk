import { DEMO_PUBLIC_SERVICES, DEMO_TRACKING_STORE } from "@/lib/demo-data";
import { deliverySettings, distanceKm, isLatLng, quoteDelivery, storeLocation, type LatLng } from "@/lib/delivery";
import { isDay, isDob } from "@/lib/dates";
import type { OrderRequest, PublicStorePayload, RequestStatus, Store } from "@/lib/types/database";

/**
 * Demo mode only (no MongoDB configured). The demo database lives in the owner's browser (localStorage),
 * but a customer opens the order page on a *different* phone, so requests need a tiny server-side
 * inbox. Kept in memory: it resets when the server restarts. Real mode uses the order_requests table.
 */
const g = globalThis as unknown as { __washdeskDemoRequests?: OrderRequest[] };
const store = (): OrderRequest[] => (g.__washdeskDemoRequests ??= []);

export const DEMO_SHOP_ID = "demo-store-1";

export interface NewRequestInput {
  name: string;
  phone: string;
  address: string;
  pickup: boolean;
  express: boolean;
  /** Customer's GPS location (pick & drop only). */
  location: LatLng | null;
  note: string;
  items: { service_id: string; qty: number }[];
  /** YYYY-MM-DD, or "" when not given. */
  dob: string;
  delivery_date: string;
}

/** Server-side pick & drop charge for a customer request: distance from the shop's saved location, never the browser's own km. */
export function quoteRequest(
  store: { lat?: unknown; lng?: unknown; delivery?: unknown },
  input: Pick<NewRequestInput, "pickup" | "express" | "location">,
  subtotal: number
) {
  if (!input.pickup) return { express: false, location: null, distance_km: null, delivery_fee: 0, express_fee: 0 };
  const rules = deliverySettings(store.delivery);
  const express = input.express && rules.express_enabled;
  const shopAt = storeLocation(store);
  const distance_km = shopAt && input.location ? distanceKm(shopAt, input.location) : null;
  const q = quoteDelivery(rules, { subtotal, km: distance_km, express });
  return { express, location: input.location, distance_km, delivery_fee: q.delivery_fee, express_fee: q.express_fee };
}

export function validateRequest(b: unknown): NewRequestInput {
  const x = (b ?? {}) as Record<string, unknown>;
  const name = String(x.name ?? "").trim();
  const phone = String(x.phone ?? "");
  const address = String(x.address ?? "").trim();
  const note = String(x.note ?? "").trim();
  if (name.length < 2 || name.length > 80) throw new Error("Please enter your name");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("Enter a valid 10-digit mobile number");
  if (address.length > 300 || note.length > 300) throw new Error("Address or note is too long");
  const raw = Array.isArray(x.items) ? x.items : [];
  if (raw.length === 0 || raw.length > 40) throw new Error("Add at least one item");
  const items = raw.map((i) => {
    const r = i as Record<string, unknown>;
    const qty = Number(r.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw new Error("Invalid quantity");
    return { service_id: String(r.service_id ?? ""), qty };
  });
  const pickup = x.pickup !== false;
  const dob = String(x.dob ?? "");
  if (dob && !isDob(dob)) throw new Error("Enter a valid date of birth");
  const delivery_date = String(x.delivery_date ?? "");
  if (delivery_date && !isDay(delivery_date)) throw new Error("Choose a valid delivery date");
  const loc = x.location as Record<string, unknown> | null | undefined;
  const location = loc && isLatLng({ lat: Number(loc.lat), lng: Number(loc.lng) }) ? { lat: Number(loc.lat), lng: Number(loc.lng) } : null;
  // Someone who comes to the shop has no address to give; drop one that an older page may still send.
  return { name, phone, address: pickup ? address : "", dob, delivery_date, pickup, express: pickup && x.express === true, location: pickup ? location : null, note, items };
}

/** Prices a request from the given rate list and delivery rules. The demo in the browser passes its own edited ones. */
export function buildDemoRequest(
  input: NewRequestInput,
  shop: Pick<Store, "lat" | "lng" | "delivery"> = DEMO_TRACKING_STORE,
  services: PublicStorePayload["services"] = DEMO_PUBLIC_SERVICES
): OrderRequest {
  const items = input.items.map((i) => {
    const svc = services.find((s) => s.id === i.service_id);
    if (!svc) throw new Error("Unknown item");
    return { service_id: svc.id, item_name: svc.item_name, service_type: svc.service_type, qty: i.qty, price: svc.price };
  });
  const subtotal = items.reduce((n, i) => n + i.qty * i.price, 0);
  return {
    id: `req-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    shop_id: DEMO_SHOP_ID,
    name: input.name,
    phone: input.phone,
    address: input.address,
    pickup: input.pickup,
    note: input.note,
    dob: input.dob,
    delivery_date: input.delivery_date,
    items,
    est_total: subtotal,
    status: "new",
    order_id: null,
    created_at: new Date().toISOString(),
    ...quoteRequest(shop, input, subtotal),
  };
}

export function addDemoRequest(input: NewRequestInput): OrderRequest {
  const req = buildDemoRequest(input);
  store().unshift(req);
  if (store().length > 200) store().length = 200;
  return req;
}

export const listDemoRequests = (): OrderRequest[] => store();

export function setDemoRequestStatus(id: string, status: RequestStatus, orderId?: string) {
  const r = store().find((x) => x.id === id);
  if (!r) throw new Error("Request not found");
  r.status = status;
  r.order_id = orderId ?? null;
}
