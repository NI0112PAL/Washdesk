/**
 * Home pick & drop pricing. One function used by the customer order page, the POS and the server,
 * so every screen and the saved bill agree.
 *
 * Rule (numbers are per store, from Settings):
 *   - Every order: free within `base_free_km` (1 km).
 *   - Order of `min_order` or more (₹199+): free within `free_km` (2 km).
 *   - Past the free range: `per_km` (₹15) for every started km beyond it.
 *   - "Fast pick & drop": flat `express_fee` (₹50) on top.
 *   - Beyond `max_km` the shop has to confirm, so no charge is quoted.
 *
 * Example, order ₹250 at 3.4 km: free up to 2 km, 1.4 km extra -> 2 km x ₹15 = ₹30.
 */

export type DeliverySettings = {
  base_free_km: number;
  free_km: number;
  min_order: number;
  per_km: number;
  max_km: number;
  express_enabled: boolean;
  express_fee: number;
};

export const DEFAULT_DELIVERY: DeliverySettings = {
  base_free_km: 1,
  free_km: 2,
  min_order: 199,
  per_km: 15,
  max_km: 10,
  express_enabled: true,
  express_fee: 50,
};

export type LatLng = { lat: number; lng: number };

/** Number in [min, max]; km keep one decimal, rupees are whole. */
const num = (v: unknown, fallback: number, min: number, max: number, decimals: 0 | 1): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const f = decimals ? 10 : 1;
  return Math.min(max, Math.max(min, Math.round(n * f) / f));
};

/** Stored settings (possibly missing on older stores, or untrusted input) -> complete, sane settings. */
export function deliverySettings(raw?: unknown): DeliverySettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_DELIVERY;
  const base_free_km = num(r.base_free_km, d.base_free_km, 0, 50, 1);
  const free_km = Math.max(base_free_km, num(r.free_km, d.free_km, 0, 50, 1));
  return {
    base_free_km,
    free_km,
    min_order: num(r.min_order, d.min_order, 0, 100000, 0),
    per_km: num(r.per_km, d.per_km, 0, 1000, 0),
    max_km: Math.max(free_km, num(r.max_km, d.max_km, 1, 100, 1)),
    express_enabled: typeof r.express_enabled === "boolean" ? r.express_enabled : d.express_enabled,
    express_fee: num(r.express_fee, d.express_fee, 0, 10000, 0),
  };
}

export function isLatLng(v: unknown): v is LatLng {
  if (!v || typeof v !== "object") return false;
  const { lat, lng } = v as Record<string, unknown>;
  return typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
}

/** Straight-line distance in km, to 0.1 km. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** "23.0225, 72.5714" or a Google Maps link containing "@23.02,72.57" / "q=23.02,72.57" -> LatLng. */
export function parseLatLng(text: string): LatLng | null {
  const m = text.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const p = { lat: Number(m[1]), lng: Number(m[2]) };
  return isLatLng(p) ? p : null;
}

export function mapsLink(p: LatLng): string {
  return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
}

export type DeliveryQuote = {
  /** Free range that applies to this order. */
  free_km: number;
  /** Whole km charged beyond the free range. */
  extra_km: number;
  /** Distance part; null when the distance is unknown or beyond max_km (shop confirms). */
  delivery_fee: number | null;
  express_fee: number;
  out_of_range: boolean;
};

export function quoteDelivery(
  s: DeliverySettings,
  input: { subtotal: number; km: number | null; express: boolean }
): DeliveryQuote {
  const free_km = input.subtotal >= s.min_order ? Math.max(s.free_km, s.base_free_km) : s.base_free_km;
  const express_fee = input.express && s.express_enabled ? s.express_fee : 0;
  const km = input.km;
  if (km === null || !Number.isFinite(km) || km < 0) return { free_km, extra_km: 0, delivery_fee: null, express_fee, out_of_range: false };
  if (km > s.max_km) return { free_km, extra_km: 0, delivery_fee: null, express_fee, out_of_range: true };
  // Round to 0.1 km first so float noise (2.0000001) never bills an extra km.
  const over = Math.round((km - free_km) * 10) / 10;
  const extra_km = over > 0 ? Math.ceil(over) : 0;
  return { free_km, extra_km, delivery_fee: extra_km * s.per_km, express_fee, out_of_range: false };
}

/** Stored lat/lng pair -> LatLng, or null when the shop has not set its location. */
export function storeLocation(s: { lat?: unknown; lng?: unknown } | null | undefined): LatLng | null {
  const p = { lat: s?.lat, lng: s?.lng };
  return isLatLng(p) ? p : null;
}

/** Order document (Mongo lean or demo) -> the pick & drop and discount fields the UI reads. Older orders have none. */
export function orderDeliveryOut(o: Record<string, unknown>) {
  return {
    pickup: o.pickup === true,
    express: o.express === true,
    distance_km: typeof o.distance_km === "number" ? o.distance_km : null,
    delivery_fee: typeof o.delivery_fee === "number" ? o.delivery_fee : 0,
    express_fee: typeof o.express_fee === "number" ? o.express_fee : 0,
    discount: typeof o.discount === "number" ? o.discount : 0,
    drop_photos: typeof o.drop_photos === "number" ? o.drop_photos : 0,
  };
}

/** Request document -> pick & drop fields. */
export function requestDeliveryOut(r: Record<string, unknown>) {
  return {
    express: r.express === true,
    location: isLatLng(r.location) ? { lat: r.location.lat, lng: r.location.lng } : null,
    distance_km: typeof r.distance_km === "number" ? r.distance_km : null,
    delivery_fee: typeof r.delivery_fee === "number" ? r.delivery_fee : null,
    express_fee: typeof r.express_fee === "number" ? r.express_fee : 0,
  };
}

/** Bill breakdown for an order: clothes + delivery + fast - discount = total_amount. */
export function orderCharges(o: { total_amount: number; pickup?: boolean; express?: boolean; distance_km?: number | null; delivery_fee?: number; express_fee?: number; discount?: number }) {
  const delivery = o.delivery_fee ?? 0;
  const express = o.express_fee ?? 0;
  const discount = o.discount ?? 0;
  return {
    /** Order has pick & drop lines to show. */
    show: o.pickup === true || delivery > 0 || express > 0,
    fast: o.express === true,
    clothes: o.total_amount - delivery - express + discount,
    discount,
    delivery,
    express,
    km: typeof o.distance_km === "number" ? o.distance_km : null,
  };
}

/** Replace {name} placeholders in a translated string. */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
}
