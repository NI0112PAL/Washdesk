import { DEMO_PUBLIC_SERVICES, DEMO_TRACKING_STORE } from "@/lib/demo-data";
import crypto from "crypto";
import { cleanDob, cleanWantedDate } from "@/lib/dates";
import { deliverySettings, distanceKm, isLatLng, orderDeliveryOut, quoteDelivery, storeLocation, type LatLng } from "@/lib/delivery";
import { MAX_CUSTOMER_PHOTOS, photoUrl, readJpeg } from "@/lib/photos";
import { ORDER_STATUSES, type Order, type OrderPhoto, type OrderRequest, type RequestStatus } from "@/lib/types/database";

/**
 * Demo mode only (no MongoDB configured). The demo database lives in the owner's browser (localStorage),
 * but a customer opens the order page on a *different* phone, so requests need a tiny server-side
 * inbox. Kept in memory: it resets when the server restarts. Real mode uses the order_requests table.
 */
type DemoRequest = OrderRequest & { order?: Order };
const g = globalThis as unknown as { __washdeskDemoRequests?: DemoRequest[]; __washdeskDemoPhotos?: Map<string, Buffer> };
const store = (): DemoRequest[] => (g.__washdeskDemoRequests ??= []);
const demoPhotos = (): Map<string, Buffer> => (g.__washdeskDemoPhotos ??= new Map());
const MAX_DEMO_PHOTOS = 40;

/** Unguessable part of a tracking link. */
export const newTrackingToken = () => crypto.randomBytes(16).toString("hex");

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
  dob: string | null;
  wanted_date: string | null;
  photos: Buffer[];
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
  const loc = x.location as Record<string, unknown> | null | undefined;
  const location = loc && isLatLng({ lat: Number(loc.lat), lng: Number(loc.lng) }) ? { lat: Number(loc.lat), lng: Number(loc.lng) } : null;
  const photos = Array.isArray(x.photos) ? x.photos : [];
  if (photos.length > MAX_CUSTOMER_PHOTOS) throw new Error("Too many photos");
  return {
    name, phone, address, pickup, express: pickup && x.express === true, location: pickup ? location : null, note, items,
    dob: cleanDob(x.dob), wanted_date: cleanWantedDate(x.wanted_date), photos: photos.map(readJpeg),
  };
}

export function addDemoRequest(input: NewRequestInput): OrderRequest {
  const items = input.items.map((i) => {
    const svc = DEMO_PUBLIC_SERVICES.find((s) => s.id === i.service_id);
    if (!svc) throw new Error("Unknown item");
    return { service_id: svc.id, item_name: svc.item_name, service_type: svc.service_type, qty: i.qty, price: svc.price };
  });
  const subtotal = items.reduce((n, i) => n + i.qty * i.price, 0);
  const now = new Date().toISOString();
  const photos = input.photos.map((data): OrderPhoto => {
    const id = `demo-${newTrackingToken()}`;
    demoPhotos().set(id, data);
    return { id, stage: "customer", url: photoUrl(id), created_at: now };
  });
  for (const old of demoPhotos().keys()) {
    if (demoPhotos().size <= MAX_DEMO_PHOTOS) break;
    demoPhotos().delete(old);
  }
  const req: DemoRequest = {
    id: `req-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    shop_id: DEMO_SHOP_ID,
    name: input.name,
    phone: input.phone,
    address: input.address,
    pickup: input.pickup,
    note: input.note,
    items,
    est_total: subtotal,
    status: "new",
    order_id: null,
    created_at: now,
    public_token: newTrackingToken(),
    dob: input.dob,
    wanted_date: input.wanted_date,
    photos,
    ...quoteRequest(DEMO_TRACKING_STORE, input, subtotal),
  };
  store().unshift(req);
  if (store().length > 200) store().length = 200;
  return req;
}

export const listDemoRequests = (): OrderRequest[] => store();


export const getDemoPhoto = (id: string): Buffer | null => demoPhotos().get(id) ?? null;

export function setDemoRequestStatus(id: string, status: RequestStatus, orderId?: string, order?: unknown) {
  const r = store().find((x) => x.id === id);
  if (!r) throw new Error("Request not found");
  if (order) r.order = cleanDemoOrder(order, r);
  r.status = status;
  r.order_id = orderId ?? null;
}

/** Demo orders live in the shop's browser; it sends a copy here so the customer's tracking link stays live. */
function cleanDemoOrder(v: unknown, r: DemoRequest): Order {
  const x = v as Record<string, unknown>;
  const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
  const text = (t: unknown) => String(t ?? "").slice(0, 80);
  const date = (d: unknown) => new Date(String(d)).toISOString(); // throws on nonsense
  const status = ORDER_STATUSES.find((s) => s === x.order_status);
  if (!status) throw new Error("Invalid order");
  const total = num(x.total_amount), paid = num(x.advance_paid);
  return {
    id: text(x.id), shop_id: DEMO_SHOP_ID, order_number: num(x.order_number), customer_id: "",
    items: (Array.isArray(x.items) ? x.items : []).slice(0, 40).map((i) => ({ item_name: text(i?.item_name), service_type: text(i?.service_type) as Order["items"][number]["service_type"], qty: num(i?.qty), price: num(i?.price) })),
    total_amount: total, advance_paid: paid, balance_amount: Math.max(0, total - paid),
    payment_status: paid >= total ? "Paid" : paid > 0 ? "Partial" : "Unpaid",
    order_status: status, delivery_date: date(x.delivery_date), created_at: date(x.created_at),
    ...orderDeliveryOut(x),
    customer: { id: "", org_id: "", shop_id: DEMO_SHOP_ID, phone: "", name: r.name, address: "" },
  };
}

export function findDemoTracking(token: string) {
  const r = store().find((x) => x.public_token === token);
  if (!r) return null;
  const { order, photos, ...pending } = r;
  return { order: order ?? null, pending: order ? null : pending, photos: photos ?? [] };
}
