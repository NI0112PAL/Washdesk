import { useSyncExternalStore } from "react";
import type { ServiceType } from "@/lib/types/database";

/**
 * "Your orders" for the customer app, kept on the customer's own phone (localStorage). There are no customer
 * accounts, so this is what lets a returning customer re-order in two taps and see where their clothes are.
 *  - "request": an order the customer sent from /order/<slug> (what they asked for, so it can be repeated)
 *  - "track":   a tracking link they opened from the shop's WhatsApp message (status is fetched live)
 */
export interface SavedLine {
  service_id: string;
  item_name: string;
  service_type: ServiceType;
  qty: number;
  price: number;
}
export type SavedRequest = { kind: "request"; id: string; slug: string; at: string; lines: SavedLine[]; total: number; pickup: boolean; express?: boolean };
export type SavedTracking = { kind: "track"; slug: string; token: string; shop: string; orderNumber: number; status: string; at: string };
export type SavedOrder = SavedRequest | SavedTracking;

const KEY = "washdesk_my_orders";
const EVENT = "washdesk-my-orders";
const MAX = 30;
const EMPTY: SavedOrder[] = [];

let cacheRaw: string | null = null;
let cache: SavedOrder[] = EMPTY;

function valid(x: unknown): x is SavedOrder {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (typeof o.slug !== "string" || typeof o.at !== "string") return false;
  if (o.kind === "request") return Array.isArray(o.lines);
  if (o.kind === "track") return typeof o.token === "string" && typeof o.orderNumber === "number";
  return false;
}

/** Stable reference while the stored text is unchanged (required by useSyncExternalStore). */
function read(): SavedOrder[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cache; // private mode / blocked storage: behave as empty
  }
  if (raw === cacheRaw) return cache;
  cacheRaw = raw;
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    cache = Array.isArray(parsed) ? parsed.filter(valid) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(list: SavedOrder[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* storage full or blocked: history is a convenience, never an error */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function newRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
}

export function saveRequest(order: SavedRequest) {
  write([order, ...read()]);
}

/** Opening the same tracking link again moves it to the top and refreshes its status. */
export function saveTracking(order: SavedTracking) {
  const rest = read().filter((x) => !(x.kind === "track" && x.slug === order.slug && x.token === order.token));
  write([order, ...rest]);
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function useSavedOrders(): SavedOrder[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Secret of the customer's "all my orders" link, one per shop, so they open the link only once on a phone. */
const LINK_KEY = "washdesk_orders_link";

function readLinks(): Record<string, string> {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(LINK_KEY) || "{}");
    return x && typeof x === "object" ? (x as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function getOrdersKey(slug: string): string | null {
  const key = readLinks()[slug];
  return typeof key === "string" ? key : null;
}

/** null forgets it. Returns false when this browser cannot keep it (private mode). */
export function setOrdersKey(slug: string, key: string | null): boolean {
  try {
    const links = readLinks();
    if (key) links[slug] = key;
    else delete links[slug];
    localStorage.setItem(LINK_KEY, JSON.stringify(links));
    return true;
  } catch {
    return false;
  }
}
