import type {
  Customer,
  Invite,
  Membership,
  Order,
  OrderEvent,
  OrderPhoto,
  OrderStatus,
  Organization,
  Payment,
  PaymentMethod,
  Role,
  ServiceItem,
  ServiceType,
  Store,
  User,
  OrderRequest,
  PastOrders,
  PublicStorePayload,
} from "@/lib/types/database";
import { roleHas, highestRole, type Permission } from "@/lib/permissions";
import { buildOrderMessage, buildPastOrdersMessage } from "@/lib/messages";
import { getWhatsAppUrl } from "@/lib/utils";
import { DEMO_CATALOG, DEMO_TRACKING_STORE } from "@/lib/demo-data";
import { deliverySettings, quoteDelivery, storeLocation } from "@/lib/delivery";
import { overviewFromRecords } from "@/lib/admin-overview";
import { isDob } from "@/lib/dates";
import { groupPhotos, type PhotoEntry } from "@/lib/photo-groups";
import { buildDemoRequest, validateRequest } from "./demo-requests";
import type {
  CustomerSummary,
  DashboardStats,
  OrderDetail,
  OrderPage,
  OrderQuery,
  OrgSummary,
  ReportData,
  Repo,
  SessionData,
} from "./types";

/* -------------------------------------------------------------------------- */
/* Persona (who is "logged in" in demo mode)                                   */
/* -------------------------------------------------------------------------- */

export type DemoPersona = "owner" | "manager" | "cashier" | "operator" | "super_admin";
const PERSONA_KEY = "washdesk_demo_persona";
const DB_KEY = "washdesk_demo_db_v3"; // v3: customers have a date of birth
const PHOTO_KEY = "washdesk_demo_photos";
const REQUEST_KEY = "washdesk_demo_requests";

export function getDemoPersona(): DemoPersona | null {
  if (typeof window === "undefined") return null;
  return (localStorage.getItem(PERSONA_KEY) as DemoPersona | null) ?? null;
}
export function setDemoPersona(p: DemoPersona | null) {
  if (typeof window === "undefined") return;
  if (p) {
    localStorage.setItem(PERSONA_KEY, p);
    document.cookie = "washdesk_demo=1; path=/; max-age=86400";
  } else {
    localStorage.removeItem(PERSONA_KEY);
    document.cookie = "washdesk_demo=; path=/; max-age=0";
  }
}
export function resetDemoData() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem(PHOTO_KEY);
  localStorage.removeItem(REQUEST_KEY);
}

/* -------------------------------------------------------------------------- */
/* Database                                                                    */
/* -------------------------------------------------------------------------- */

interface Db {
  orgs: Organization[];
  stores: Store[];
  users: User[];
  memberships: Membership[];
  invites: Invite[];
  customers: Customer[];
  services: ServiceItem[];
  orders: Order[];
  payments: Payment[];
  events: OrderEvent[];
  counters: Record<string, number>;
  waKey: Record<string, boolean>;
}

const HOUR = 3600 * 1000;
const ORG1 = "demo-org-1";
const ORG2 = "demo-org-2";
export const DEMO_STORE_1 = "demo-store-1";
export const DEMO_STORE_2 = "demo-store-2";
const STORE_3 = "demo-store-3";

let seq = 0;
function uid(prefix: string) {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function seedDb(): Db {
  const now = Date.now();
  const validTill = new Date(now + 365 * 24 * HOUR).toISOString().slice(0, 10);

  const orgs: Organization[] = [
    { id: ORG1, name: "SparkClean Laundry", owner_id: "u-owner", plan: "standard", subscription_status: "active", valid_till: validTill, created_at: new Date(now - 90 * 24 * HOUR).toISOString() },
    { id: ORG2, name: "Fresh & Press Co.", owner_id: "u-other", plan: "starter", subscription_status: "expired", valid_till: "2026-10-31", created_at: new Date(now - 200 * 24 * HOUR).toISOString() },
  ];
  const mkStore = (id: string, org: string, code: string, name: string, slug: string, phone: string, address: string, upi: string | null): Store => ({
    id, org_id: org, code, name, slug, logo_url: null, phone, address, upi_id: upi,
    whatsapp_enabled: false, whatsapp_provider: "AiSensy", created_at: new Date(now - 80 * 24 * HOUR).toISOString(),
  });
  const stores: Store[] = [
    mkStore(DEMO_STORE_1, ORG1, "S1", "SparkClean — Hauz Khas", "demo", DEMO_TRACKING_STORE.phone, "12 Hauz Khas Village, New Delhi", "sparkclean@upi"),
    mkStore(DEMO_STORE_2, ORG1, "S2", "SparkClean — Saket", "sparkclean-saket", "9876501234", "B-4 Saket District Centre, New Delhi", "sparkclean.saket@upi"),
    mkStore(STORE_3, ORG2, "S1", "Fresh & Press — Rohini", "fresh-press", "9811100000", "Sector 7 Rohini, New Delhi", null),
  ];
  const mkUser = (id: string, name: string, email: string, role: User["role"] = "staff"): User => ({ id, name, email, role, created_at: new Date(now - 90 * 24 * HOUR).toISOString() });
  const users: User[] = [
    mkUser("u-owner", "Rajesh Kumar", "owner@sparkclean.in"),
    mkUser("u-manager", "Neha Gupta", "neha@sparkclean.in"),
    mkUser("u-cashier", "Amit Singh", "amit@sparkclean.in"),
    mkUser("u-operator", "Sunil Yadav", "sunil@sparkclean.in"),
    mkUser("u-admin", "Platform Admin", "admin@washdesk.in", "super_admin"),
    mkUser("u-other", "Pooja Arora", "pooja@freshpress.in"),
  ];
  const memberships: Membership[] = [
    { id: "m1", user_id: "u-owner", org_id: ORG1, shop_id: null, role: "owner" },
    { id: "m2", user_id: "u-manager", org_id: ORG1, shop_id: DEMO_STORE_1, role: "manager" },
    { id: "m3", user_id: "u-cashier", org_id: ORG1, shop_id: DEMO_STORE_1, role: "cashier" },
    { id: "m4", user_id: "u-operator", org_id: ORG1, shop_id: DEMO_STORE_1, role: "operator" },
    { id: "m5", user_id: "u-other", org_id: ORG2, shop_id: null, role: "owner" },
  ];

  const services: ServiceItem[] = [];
  [DEMO_STORE_1, DEMO_STORE_2, STORE_3].forEach((sid, si) => {
    DEMO_CATALOG.forEach(([type, name, price, icon], i) => {
      services.push({
        id: `svc-${si}-${i}`, shop_id: sid, item_name: name, service_type: type,
        price: price + (si === 1 ? 5 : 0), icon_name: icon, created_at: "",
      });
    });
  });

  const names: [string, string, string][] = [
    ["9811223344", "Aarav Sharma", "B-14 Hauz Khas"],
    ["9822334455", "Priya Verma", "42 Saket Enclave"],
    ["9833445566", "Rohan Mehta", "18 Vasant Kunj"],
    ["9844556677", "Sneha Kapoor", "C-9 Green Park"],
    ["9855667788", "Vikram Malhotra", "77 Malviya Nagar"],
    ["9866778899", "Anjali Desai", "5 Mehrauli Road"],
  ];
  const customers: Customer[] = names.map(([phone, name, address], i) => ({
    id: `cust-${i}`, org_id: ORG1, shop_id: i % 3 === 1 ? DEMO_STORE_2 : DEMO_STORE_1, phone, name, address,
    // Two birthdays this month, one next month, one later, and two customers who have not told theirs.
    dob: i < 4 ? `${1984 + i * 4}-${String(((new Date(now).getMonth() + [0, 0, 1, 5][i]) % 12) + 1).padStart(2, "0")}-${String(6 + i * 7).padStart(2, "0")}` : null,
  }));

  const db: Db = {
    orgs, stores, users, memberships, invites: [], customers, services,
    orders: [], payments: [], events: [], counters: {}, waKey: {},
  };

  // 18 deterministic orders over the last ~9 days across both stores
  const pick = (shop: string) => services.filter((s) => s.shop_id === shop);
  for (let i = 0; i < 18; i++) {
    const shop = i % 3 === 2 ? DEMO_STORE_2 : DEMO_STORE_1;
    const list = pick(shop);
    const nItems = 1 + (i % 3);
    const items = Array.from({ length: nItems }, (_, k) => {
      const s = list[(i * 5 + k * 7) % list.length];
      return { item_name: s.item_name, service_type: s.service_type, qty: 1 + ((i + k) % 4), price: s.price, notes: i % 5 === 0 && k === 0 ? "Coffee stain on collar" : null };
    });
    const total = items.reduce((a, it) => a + it.qty * it.price, 0);
    const ageH = (17 - i) * 11 + 3;
    const created = now - ageH * HOUR;
    const delivery = created + 48 * HOUR;
    const status: OrderStatus = ageH > 100 ? "Delivered" : ageH > 70 ? (i % 2 ? "Delivered" : "Ready") : ageH > 40 ? "Ready" : ageH > 14 ? "Processing" : "Received";
    const paid = status === "Delivered" ? total : i % 4 === 0 ? 0 : i % 4 === 1 ? Math.round(total / 2 / 10) * 10 : i % 4 === 2 ? total : Math.round(total / 3 / 10) * 10;
    const customer = customers[i % customers.length];
    const num = ++db.counters[shop] || (db.counters[shop] = 1001);
    const order: Order = {
      id: `ord-${i}`, shop_id: shop, order_number: num, public_token: `tok${i}${shop.slice(-1)}abcdef12345`,
      customer_id: customer.id, items, total_amount: total, advance_paid: 0, balance_amount: total,
      payment_status: "Unpaid", order_status: "Received", delivery_date: new Date(delivery).toISOString(), created_at: new Date(created).toISOString(),
    };
    db.orders.push(order);
    db.events.push({ id: `ev-${i}-0`, order_id: order.id, from_status: null, to_status: "Received", changed_by: "u-cashier", created_at: order.created_at });
    const path: OrderStatus[] = ["Processing", "Ready", "Delivered"];
    let from: OrderStatus = "Received";
    for (const to of path) {
      if (["Received", "Processing", "Ready", "Delivered"].indexOf(status) < ["Received", "Processing", "Ready", "Delivered"].indexOf(to)) break;
      db.events.push({ id: `ev-${i}-${to}`, order_id: order.id, from_status: from, to_status: to, changed_by: "u-operator", created_at: new Date(created + (path.indexOf(to) + 1) * 14 * HOUR).toISOString() });
      from = to;
    }
    order.order_status = status;
    if (paid > 0) {
      const first = status === "Delivered" && i % 2 === 0 ? Math.round(paid / 2) : paid;
      db.payments.push({ id: `pay-${i}-a`, shop_id: shop, order_id: order.id, amount: first, method: i % 3 === 0 ? "upi" : "cash", received_by: "u-cashier", created_at: order.created_at });
      if (first < paid) db.payments.push({ id: `pay-${i}-b`, shop_id: shop, order_id: order.id, amount: paid - first, method: "cash", received_by: "u-cashier", created_at: new Date(created + 50 * HOUR).toISOString() });
    }
    syncOrderMoney(db, order);
  }
  return db;
}

function syncOrderMoney(db: Db, order: Order) {
  const paid = db.payments.filter((p) => p.order_id === order.id).reduce((a, p) => a + p.amount, 0);
  order.advance_paid = paid;
  order.balance_amount = Math.max(0, order.total_amount - paid);
  order.payment_status = order.balance_amount <= 0 ? "Paid" : paid > 0 ? "Partial" : "Unpaid";
}

function load(): Db {
  if (typeof window === "undefined") return seedDb();
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw) as Db;
  } catch {
    /* fall through to reseed */
  }
  const db = seedDb();
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  return db;
}
function save(db: Db) {
  if (typeof window !== "undefined") localStorage.setItem(DB_KEY, JSON.stringify(db));
}

/* -------------------------------------------------------------------------- */
/* Repo                                                                        */
/* -------------------------------------------------------------------------- */

const PERSONA_USER: Record<DemoPersona, string> = {
  owner: "u-owner", manager: "u-manager", cashier: "u-cashier", operator: "u-operator", super_admin: "u-admin",
};

function currentUser(db: Db): User {
  const p = getDemoPersona() ?? "owner";
  return db.users.find((u) => u.id === PERSONA_USER[p])!;
}

function myMemberships(db: Db): Membership[] {
  const u = currentUser(db);
  return db.memberships.filter((m) => m.user_id === u.id);
}

function accessibleStores(db: Db): Store[] {
  const u = currentUser(db);
  if (u.role === "super_admin") return db.stores;
  const ms = myMemberships(db);
  return db.stores.filter((s) => ms.some((m) => m.org_id === s.org_id && (m.shop_id === null || m.shop_id === s.id)));
}

function roleIn(db: Db, storeId: string): Role | null {
  const s = db.stores.find((x) => x.id === storeId);
  if (!s) return null;
  return highestRole(
    myMemberships(db).filter((m) => m.org_id === s.org_id && (m.shop_id === null || m.shop_id === storeId)).map((m) => m.role)
  );
}

function assertCan(db: Db, storeId: string, perm: Permission) {
  if (currentUser(db).role === "super_admin") return;
  if (!roleHas(roleIn(db, storeId), perm)) throw new Error("You don't have permission to do this in this store.");
}

function assertActive(db: Db, storeId: string) {
  const s = db.stores.find((x) => x.id === storeId);
  const org = db.orgs.find((o) => o.id === s?.org_id);
  if (!org || org.subscription_status !== "active" || org.valid_till < new Date().toISOString().slice(0, 10)) {
    throw new Error("Subscription expired. Please contact support to renew.");
  }
}

function assertOrgOwner(db: Db, orgId: string) {
  if (currentUser(db).role === "super_admin") return;
  const ok = myMemberships(db).some((m) => m.org_id === orgId && m.role === "owner" && m.shop_id === null);
  if (!ok) throw new Error("Only the business owner can do this.");
}

function withCustomer(db: Db, o: Order): Order {
  return { ...o, customer: db.customers.find((c) => c.id === o.customer_id) };
}

/** Demo photos live in this browser, apart from the demo database because they are big. */
function loadPhotos(): OrderPhoto[] {
  try {
    return JSON.parse(localStorage.getItem(PHOTO_KEY) || "[]") as OrderPhoto[];
  } catch {
    return [];
  }
}
function savePhotos(photos: OrderPhoto[]) {
  // The browser gives about 5 MB: when that is full, the oldest photos make room for the new one.
  for (let list = photos; list.length > 0; list = list.slice(1)) {
    try {
      localStorage.setItem(PHOTO_KEY, JSON.stringify(list));
      return;
    } catch {
      /* full: try again with one photo less */
    }
  }
  throw new Error("This browser has no space left for the photo.");
}

/** The order behind a demo tracking link, when it was made in this same browser. */
export function findDemoTracking(token: string): { store: Store; order: Order; photos: OrderPhoto[] } | null {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) return null;
  const db = JSON.parse(raw) as Db;
  const order = db.orders.find((o) => o.public_token === token);
  const store = db.stores.find((s) => s.id === order?.shop_id);
  if (!order || !store) return null;
  return { store, order: withCustomer(db, order), photos: loadPhotos().filter((p) => p.ref_id === order.id) };
}

const demoOrdersKey = (customerId: string) => `demo-${customerId}`;
/** A seeded customer with several orders, to show the page without going through the demo Store Admin first. */
export const DEMO_SAMPLE_ORDERS_KEY = demoOrdersKey("cust-0");

/** The demo's version of /api/my-orders, from the demo database in this browser. */
export function findDemoPastOrders(key: string): PastOrders | null {
  const db = load();
  const customer = db.customers.find((c) => demoOrdersKey(c.id) === key);
  if (!customer) return null;
  return {
    name: customer.name,
    orders: db.orders
      .filter((o) => o.customer_id === customer.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((o) => {
        const branch = db.stores.find((s) => s.id === o.shop_id)!;
        // Demo tracking pages exist only under the "demo" slug.
        return { ...o, token: o.public_token ?? String(o.order_number), slug: "demo", shop: branch.name };
      }),
    requests: loadLocalRequests()
      .filter((r) => r.phone === customer.phone && r.status === "new")
      .map((r) => ({ id: r.id, items: r.items, total: r.est_total + (r.delivery_fee ?? 0) + (r.express_fee ?? 0), created_at: r.created_at })),
  };
}

/** The sample shop as the demo Store Admin in this browser last saved it, or null when that demo was never opened. */
export function findDemoShop(): PublicStorePayload | null {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) return null;
  const db = JSON.parse(raw) as Db;
  const store = db.stores.find((s) => s.id === DEMO_STORE_1);
  if (!store) return null;
  const { name, slug, logo_url, address, phone } = store;
  return {
    sample: true,
    shop: { name, slug, logo_url, address, phone, location: storeLocation(store), delivery: deliverySettings(store.delivery) },
    services: db.services
      .filter((s) => s.shop_id === DEMO_STORE_1)
      .map(({ id, item_name, service_type, price, icon_name }) => ({ id, item_name, service_type, price, icon_name })),
  };
}

function loadLocalRequests(): OrderRequest[] {
  try {
    return JSON.parse(localStorage.getItem(REQUEST_KEY) || "[]") as OrderRequest[];
  } catch {
    return [];
  }
}
function saveLocalRequests(list: OrderRequest[]) {
  localStorage.setItem(REQUEST_KEY, JSON.stringify(list.slice(0, 200)));
}

/**
 * Keeps an order placed on the sample shop's page in this browser, priced from the rates edited here, so the demo
 * Store Admin always finds it. `serverId` is its id in the server inbox (which other devices use), when it got there.
 */
export function saveDemoRequest(body: unknown, serverId?: string) {
  const db = load();
  const store = db.stores.find((s) => s.id === DEMO_STORE_1);
  const req = buildDemoRequest(validateRequest(body), store, db.services.filter((s) => s.shop_id === DEMO_STORE_1));
  saveLocalRequests([serverId ? { ...req, id: serverId } : req, ...loadLocalRequests()]);
}

const sleep = () => Promise.resolve();

/** Orders placed in this browser, plus those other devices sent to the server inbox. */
async function fetchDemoRequests(): Promise<OrderRequest[]> {
  const local = loadLocalRequests();
  try {
    const res = await fetch("/api/order-request", { cache: "no-store" });
    if (!res.ok) return local;
    const remote = ((await res.json()).requests ?? []) as OrderRequest[];
    const seen = new Set(local.map((r) => r.id));
    return [...local, ...remote.filter((r) => !seen.has(r.id))].sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch {
    return local;
  }
}

export const demoRepo: Repo = {
  async loadSession(): Promise<SessionData | null> {
    await sleep();
    if (!getDemoPersona()) return null;
    const db = load();
    const user = currentUser(db);
    const isSuperAdmin = user.role === "super_admin";
    const memberships = myMemberships(db);
    const stores = accessibleStores(db);
    const orgId = memberships[0]?.org_id;
    return {
      user,
      isSuperAdmin,
      org: isSuperAdmin ? null : db.orgs.find((o) => o.id === orgId) ?? null,
      stores: isSuperAdmin ? [] : stores,
      memberships,
    };
  },

  async onboard() {
    throw new Error("Onboarding is not available in demo mode.");
  },

  async createStore({ orgId, name, phone, address, copyFrom }) {
    const db = load();
    assertOrgOwner(db, orgId);
    if (name.trim().length < 2) throw new Error("Store name is required.");
    const n = db.stores.filter((s) => s.org_id === orgId).length + 1;
    const id = uid("store");
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + id.slice(-4);
    db.stores.push({
      id, org_id: orgId, code: `S${n}`, name: name.trim(), slug, logo_url: null, phone, address, upi_id: null,
      whatsapp_enabled: false, whatsapp_provider: "AiSensy", created_at: new Date().toISOString(),
    });
    const source = db.services.filter((s) => s.shop_id === (copyFrom ?? DEMO_STORE_1));
    source.forEach((s) => db.services.push({ ...s, id: uid("svc"), shop_id: id }));
    save(db);
    return id;
  },

  async updateStore(id, patch) {
    const db = load();
    assertCan(db, id, "store.settings");
    const s = db.stores.find((x) => x.id === id);
    if (!s) throw new Error("Store not found.");
    Object.assign(s, patch);
    save(db);
  },

  async renameOrg(orgId, name) {
    const db = load();
    assertOrgOwner(db, orgId);
    const o = db.orgs.find((x) => x.id === orgId);
    if (o && name.trim()) o.name = name.trim();
    save(db);
  },

  async saveWhatsAppKey(storeId, key) {
    const db = load();
    assertCan(db, storeId, "store.settings");
    const st = db.stores.find((x) => x.id === storeId);
    if (st) {
      st.whatsapp_enabled = Boolean(key);
      save(db);
    }
  },

  async listServices(storeId) {
    const db = load();
    return db.services
      .filter((s) => s.shop_id === storeId)
      .sort((a, b) => a.service_type.localeCompare(b.service_type) || a.item_name.localeCompare(b.item_name));
  },

  async addService(storeId, input) {
    const db = load();
    assertCan(db, storeId, "services.manage");
    if (!input.item_name.trim()) throw new Error("Item name is required.");
    if (!(input.price >= 0)) throw new Error("Enter a valid price.");
    if (db.services.some((s) => s.shop_id === storeId && s.item_name.toLowerCase() === input.item_name.trim().toLowerCase() && s.service_type === input.service_type)) {
      throw new Error("This item already exists for that service.");
    }
    db.services.push({ id: uid("svc"), shop_id: storeId, created_at: new Date().toISOString(), ...input, item_name: input.item_name.trim() });
    save(db);
  },

  async updateService(id, patch) {
    const db = load();
    const s = db.services.find((x) => x.id === id);
    if (!s) throw new Error("Item not found.");
    assertCan(db, s.shop_id, "services.manage");
    Object.assign(s, patch);
    save(db);
  },

  async deleteService(id) {
    const db = load();
    const s = db.services.find((x) => x.id === id);
    if (!s) return;
    assertCan(db, s.shop_id, "services.manage");
    db.services = db.services.filter((x) => x.id !== id);
    save(db);
  },

  async findCustomer(orgId, phone) {
    const db = load();
    return db.customers.find((c) => c.org_id === orgId && c.phone === phone) ?? null;
  },

  async listCustomers(orgId, search, limit, offset, birthMonth) {
    const db = load();
    const q = search.trim().toLowerCase();
    const stores = new Set(accessibleStores(db).map((s) => s.id));
    let list = db.customers.filter((c) => c.org_id === orgId);
    if (q) list = list.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q));
    if (birthMonth) list = list.filter((c) => c.dob && Number(c.dob.slice(5, 7)) === birthMonth);
    const rows: CustomerSummary[] = list.map((c) => {
      const os = db.orders.filter((o) => o.customer_id === c.id && stores.has(o.shop_id));
      return {
        customer: c,
        orders_count: os.length,
        total_spent: os.reduce((a, o) => a + o.total_amount, 0),
        dues: os.reduce((a, o) => a + o.balance_amount, 0),
        last_order_at: os.map((o) => o.created_at).sort().pop() ?? null,
      };
    });
    if (birthMonth) rows.sort((a, b) => a.customer.dob!.slice(8).localeCompare(b.customer.dob!.slice(8)));
    else rows.sort((a, b) => (b.last_order_at ?? "").localeCompare(a.last_order_at ?? ""));
    return { rows: rows.slice(offset, offset + limit), total: rows.length };
  },

  async listOrders(q: OrderQuery): Promise<OrderPage> {
    const db = load();
    const allowed = new Set(accessibleStores(db).map((s) => s.id));
    const now = Date.now();
    const s = (q.search ?? "").trim().toLowerCase().replace(/^wd-/, "");
    let base = db.orders.filter((o) => q.storeIds.includes(o.shop_id) && allowed.has(o.shop_id));
    if (q.payment && q.payment !== "all") {
      base = base.filter((o) => (q.payment === "due" ? o.balance_amount > 0 : o.payment_status === q.payment));
    }
    if (q.overdueOnly) base = base.filter((o) => o.order_status !== "Delivered" && new Date(o.delivery_date).getTime() < now);
    if (s) {
      base = base.filter((o) => {
        const c = db.customers.find((x) => x.id === o.customer_id);
        return String(o.order_number).includes(s) || c?.phone.includes(s) || c?.name.toLowerCase().includes(s);
      });
    }
    const counts = { all: base.length, Received: 0, Processing: 0, Ready: 0, Delivered: 0 } as OrderPage["counts"];
    base.forEach((o) => { counts[o.order_status] += 1; });
    let list = q.status && q.status !== "all" ? base.filter((o) => o.order_status === q.status) : base;
    list = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { orders: list.slice(q.offset, q.offset + q.limit).map((o) => withCustomer(db, o)), total: list.length, counts };
  },

  async getOrderDetail(id): Promise<OrderDetail | null> {
    const db = load();
    const o = db.orders.find((x) => x.id === id);
    if (!o || !accessibleStores(db).some((s) => s.id === o.shop_id)) return null;
    return {
      order: withCustomer(db, o),
      store: db.stores.find((s) => s.id === o.shop_id)!,
      payments: db.payments.filter((p) => p.order_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at)),
      events: db.events.filter((e) => e.order_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at)),
    };
  },

  async createOrder(input) {
    const db = load();
    assertCan(db, input.storeId, "orders.create");
    assertActive(db, input.storeId);
    if (!/^[0-9]{10}$/.test(input.phone)) throw new Error("Phone must be 10 digits.");
    if (input.items.length === 0) throw new Error("Add at least one item.");
    const store = db.stores.find((s) => s.id === input.storeId)!;

    let total = 0;
    const items = input.items.map((it) => {
      const svc = db.services.find((s) => s.id === it.service_id && s.shop_id === input.storeId);
      if (!svc) throw new Error("Unknown service item.");
      if (!Number.isInteger(it.qty) || it.qty <= 0 || it.qty > 1000) throw new Error("Invalid quantity.");
      total += svc.price * it.qty;
      return { item_name: svc.item_name, service_type: svc.service_type, qty: it.qty, price: svc.price, notes: it.notes?.trim() || null };
    });
    // Home pick & drop (staff chose to deliver, so no max-range cap).
    const pickup = input.pickup === true;
    const km = pickup && typeof input.distanceKm === "number" && input.distanceKm >= 0 ? Math.round(input.distanceKm * 10) / 10 : null;
    const rules = deliverySettings(store.delivery);
    const express = pickup && input.express === true && rules.express_enabled;
    const quote = pickup ? quoteDelivery({ ...rules, max_km: Infinity }, { subtotal: total, km, express }) : null;
    const delivery = { pickup, express, distance_km: km, delivery_fee: quote?.delivery_fee ?? 0, express_fee: quote?.express_fee ?? 0 };
    total += delivery.delivery_fee + delivery.express_fee;
    if (input.advance < 0 || input.advance > total) throw new Error("Advance must be between 0 and the total.");

    if (input.dob && !isDob(input.dob)) throw new Error("Enter a valid date of birth");
    let customer = db.customers.find((c) => c.org_id === store.org_id && c.phone === input.phone);
    if (!customer) {
      if (!input.name.trim()) throw new Error("Enter the customer's name.");
      customer = { id: uid("cust"), org_id: store.org_id, shop_id: store.id, phone: input.phone, name: input.name.trim(), address: input.address.trim(), dob: input.dob || null };
      db.customers.push(customer);
    } else {
      if (input.name.trim()) customer.name = input.name.trim();
      if (input.address.trim()) customer.address = input.address.trim();
      if (input.dob) customer.dob = input.dob;
    }

    const num = (db.counters[store.id] = (db.counters[store.id] ?? 1000) + 1);
    const order: Order = {
      id: uid("ord"), shop_id: store.id, order_number: num, public_token: uid("tok").replace(/-/g, ""),
      customer_id: customer.id, items, total_amount: total, advance_paid: 0, balance_amount: total,
      payment_status: "Unpaid", order_status: "Received", delivery_date: input.deliveryDate, created_at: input.createdAt,
      ...delivery,
    };
    db.orders.push(order);
    db.events.push({ id: uid("ev"), order_id: order.id, from_status: null, to_status: "Received", changed_by: currentUser(db).id, created_at: order.created_at });
    if (input.advance > 0) {
      db.payments.push({ id: uid("pay"), shop_id: store.id, order_id: order.id, amount: input.advance, method: input.method, received_by: currentUser(db).id, created_at: new Date().toISOString() });
    }
    syncOrderMoney(db, order);
    save(db);
    return { id: order.id, order_number: order.order_number, public_token: order.public_token! };
  },

  async listPhotos(_owner, ids) {
    return loadPhotos().filter((p) => ids.includes(p.ref_id));
  },

  async savePhoto(owner, id, stage, image) {
    const db = load();
    const order = owner === "order" ? db.orders.find((o) => o.id === id) : null;
    const shopId = owner === "order" ? order?.shop_id : (await demoRepo.getRequest(id))?.shop_id;
    if (!shopId) throw new Error("Order not found.");
    assertCan(db, shopId, "orders.updateStatus");
    const photos = loadPhotos();
    const same = (p: OrderPhoto) => p.ref_id === id && p.stage === stage;
    if (order?.order_status === "Delivered" && photos.some(same)) throw new Error("The order is delivered, so its photo can't be changed.");
    const photo: OrderPhoto = { id: uid("photo"), ref_id: id, stage, url: image, created_at: new Date().toISOString() };
    savePhotos([...photos.filter((p) => !same(p)), photo]);
    return photo;
  },

  async listCustomerPhotos(storeIds, search, limit, offset) {
    const db = load();
    const allowed = new Set(accessibleStores(db).map((s) => s.id).filter((id) => storeIds.includes(id)));
    const photos = loadPhotos();
    const requests = await fetchDemoRequests();
    const entries = [...new Set(photos.map((p) => p.ref_id))].flatMap((id): PhotoEntry[] => {
      const mine = photos.filter((p) => p.ref_id === id);
      const o = db.orders.find((x) => x.id === id);
      if (o) {
        const c = db.customers.find((x) => x.id === o.customer_id);
        return [{ id, shop_id: o.shop_id, order_number: o.order_number, order_status: o.order_status, created_at: o.created_at, photos: mine, name: c?.name ?? "", phone: c?.phone ?? "" }];
      }
      const r = requests.find((x) => x.id === id);
      return r ? [{ id, shop_id: r.shop_id, order_number: null, order_status: null, created_at: r.created_at, photos: mine, name: r.name, phone: r.phone }] : [];
    });
    return groupPhotos(entries.filter((e) => allowed.has(e.shop_id)), search, offset, limit);
  },

  // Requests come from customers on other devices, so the demo inbox lives on the server (see demo-requests.ts).
  async listRequests(storeIds, view) {
    const db = load();
    const rows = await fetchDemoRequests();
    const mine = new Set(accessibleStores(db).map((s) => s.id));
    return rows.filter((r) => storeIds.includes(r.shop_id) && mine.has(r.shop_id) && (view === "new" ? r.status === "new" : r.status !== "new"));
  },

  async countNewRequests(storeIds) {
    return (await demoRepo.listRequests(storeIds, "new")).length;
  },

  async getRequest(id) {
    const db = load();
    const mine = new Set(accessibleStores(db).map((s) => s.id));
    return (await fetchDemoRequests()).find((r) => r.id === id && mine.has(r.shop_id)) ?? null;
  },

  async setRequestStatus(id, status, orderId) {
    const r = await demoRepo.getRequest(id);
    if (!r) throw new Error("Request not found");
    assertCan(load(), r.shop_id, "orders.create");
    const res = await fetch("/api/order-request", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, orderId }),
    });
    const local = loadLocalRequests();
    const mine = local.some((x) => x.id === id);
    if (!res.ok && !mine) throw new Error("Could not update the request."); // the server may have forgotten one kept here
    if (mine) saveLocalRequests(local.map((x) => (x.id === id ? { ...x, status, order_id: orderId ?? null } : x)));
    const photos = loadPhotos();
    if (orderId && photos.some((p) => p.ref_id === id)) savePhotos(photos.map((p) => (p.ref_id === id ? { ...p, ref_id: orderId } : p)));
  },

  async updateOrderStatus(orderId, status: OrderStatus) {
    const db = load();
    const o = db.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Order not found.");
    assertCan(db, o.shop_id, "orders.updateStatus");
    assertActive(db, o.shop_id);
    const legal: Record<OrderStatus, OrderStatus | null> = { Received: "Processing", Processing: "Ready", Ready: "Delivered", Delivered: null };
    if (legal[o.order_status] !== status) throw new Error(`Cannot move an order from ${o.order_status} to ${status}.`);
    db.events.push({ id: uid("ev"), order_id: o.id, from_status: o.order_status, to_status: status, changed_by: currentUser(db).id, created_at: new Date().toISOString() });
    o.order_status = status;
    save(db);
  },

  async recordPayment(orderId, amount, method: PaymentMethod) {
    const db = load();
    const o = db.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Order not found.");
    assertCan(db, o.shop_id, "payments.record");
    assertActive(db, o.shop_id);
    if (!(amount > 0)) throw new Error("Amount must be positive.");
    if (amount > o.balance_amount) throw new Error(`Amount exceeds the balance due (₹${o.balance_amount}).`);
    db.payments.push({ id: uid("pay"), shop_id: o.shop_id, order_id: o.id, amount, method, received_by: currentUser(db).id, created_at: new Date().toISOString() });
    syncOrderMoney(db, o);
    save(db);
  },

  async pastOrdersWaUrl(customerId) {
    const db = load();
    const c = db.customers.find((x) => x.id === customerId);
    if (!c) throw new Error("Customer not found");
    return getWhatsAppUrl(c.phone, buildPastOrdersMessage(c.name, db.stores.find((s) => s.id === DEMO_STORE_1)!, demoOrdersKey(c.id)));
  },

  async notifyCustomer(orderId, type) {
    const db = load();
    const o = db.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Order not found.");
    const c = db.customers.find((x) => x.id === o.customer_id)!;
    const s = db.stores.find((x) => x.id === o.shop_id)!;
    return { method: "link", waUrl: getWhatsAppUrl(c.phone, buildOrderMessage(type, o, c, s, demoOrdersKey(c.id))) };
  },

  async getDashboard(storeIds): Promise<DashboardStats> {
    const db = load();
    const allowed = new Set(accessibleStores(db).map((s) => s.id));
    const ids = storeIds.filter((i) => allowed.has(i));
    const os = db.orders.filter((o) => ids.includes(o.shop_id));
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const startIso = dayStart.toISOString();
    return {
      orders_today: os.filter((o) => o.created_at >= startIso).length,
      ready: os.filter((o) => o.order_status === "Ready").length,
      in_progress: os.filter((o) => o.order_status === "Received" || o.order_status === "Processing").length,
      overdue: os.filter((o) => o.order_status !== "Delivered" && new Date(o.delivery_date).getTime() < Date.now()).length,
      collected_today: db.payments.filter((p) => ids.includes(p.shop_id) && p.created_at >= startIso).reduce((a, p) => a + p.amount, 0),
      dues_total: os.reduce((a, o) => a + o.balance_amount, 0),
    };
  },

  async getReport(storeIds, from, to): Promise<ReportData> {
    const db = load();
    const ids = storeIds.filter((i) => roleHas(roleIn(db, i), "reports.view") || currentUser(db).role === "super_admin");
    const f = from.toISOString(), t = to.toISOString();
    const orders = db.orders.filter((o) => ids.includes(o.shop_id) && o.created_at >= f && o.created_at < t);
    const pays = db.payments.filter((p) => ids.includes(p.shop_id) && p.created_at >= f && p.created_at < t);
    const byDay = new Map<string, number>();
    pays.forEach((p) => {
      const d = new Date(p.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      byDay.set(key, (byDay.get(key) ?? 0) + p.amount);
    });
    const bySvc = new Map<ServiceType, { qty: number; amount: number }>();
    const byItem = new Map<string, { qty: number; amount: number }>();
    orders.forEach((o) => o.items.forEach((it) => {
      const a = bySvc.get(it.service_type) ?? { qty: 0, amount: 0 };
      a.qty += it.qty; a.amount += it.qty * it.price; bySvc.set(it.service_type, a);
      const b = byItem.get(it.item_name) ?? { qty: 0, amount: 0 };
      b.qty += it.qty; b.amount += it.qty * it.price; byItem.set(it.item_name, b);
    }));
    return {
      collected: pays.reduce((a, p) => a + p.amount, 0),
      orders_count: orders.length,
      orders_value: orders.reduce((a, o) => a + o.total_amount, 0),
      dues_total: db.orders.filter((o) => ids.includes(o.shop_id)).reduce((a, o) => a + o.balance_amount, 0),
      by_day: [...byDay.entries()].sort().map(([day, collected]) => ({ day, collected })),
      by_store: ids.map((id) => {
        const st = db.stores.find((s) => s.id === id)!;
        const so = orders.filter((o) => o.shop_id === id);
        return {
          shop_id: id, name: st.name,
          collected: pays.filter((p) => p.shop_id === id).reduce((a, p) => a + p.amount, 0),
          orders_count: so.length, orders_value: so.reduce((a, o) => a + o.total_amount, 0),
          dues: db.orders.filter((o) => o.shop_id === id).reduce((a, o) => a + o.balance_amount, 0),
        };
      }),
      by_service: [...bySvc.entries()].map(([service_type, v]) => ({ service_type, ...v })).sort((a, b) => b.amount - a.amount),
      top_items: [...byItem.entries()].map(([item_name, v]) => ({ item_name, ...v })).sort((a, b) => b.amount - a.amount).slice(0, 8),
    };
  },

  async listTeam(orgId) {
    const db = load();
    assertOrgOwner(db, orgId);
    return {
      members: db.memberships.filter((m) => m.org_id === orgId).map((m) => {
        const u = db.users.find((x) => x.id === m.user_id)!;
        return { ...m, user: { id: u.id, name: u.name, email: u.email } };
      }),
      invites: db.invites.filter((i) => i.org_id === orgId),
    };
  },

  async addMember(orgId, email, storeId, role) {
    const db = load();
    assertOrgOwner(db, orgId);
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) throw new Error("Enter a valid email address.");
    if (role === "owner") storeId = null;
    if (!storeId && (role === "cashier" || role === "operator")) throw new Error("Cashier / operator must be tied to a store.");
    const user = db.users.find((u) => u.email.toLowerCase() === e);
    if (user) {
      if (db.memberships.some((m) => m.user_id === user.id && m.org_id === orgId && m.shop_id === storeId)) throw new Error("This person already has that access.");
      db.memberships.push({ id: uid("m"), user_id: user.id, org_id: orgId, shop_id: storeId, role });
      save(db);
      return "added";
    }
    if (db.invites.some((i) => i.org_id === orgId && i.email === e && i.shop_id === storeId)) throw new Error("An invite is already pending for this email.");
    db.invites.push({ id: uid("inv"), org_id: orgId, shop_id: storeId, email: e, role });
    save(db);
    return "invited";
  },

  async removeMember(id) {
    const db = load();
    const m = db.memberships.find((x) => x.id === id);
    if (!m) return;
    assertOrgOwner(db, m.org_id);
    if (m.role === "owner" && db.memberships.filter((x) => x.org_id === m.org_id && x.role === "owner").length <= 1) {
      throw new Error("A business needs at least one owner.");
    }
    db.memberships = db.memberships.filter((x) => x.id !== id);
    save(db);
  },

  async removeInvite(id) {
    const db = load();
    const i = db.invites.find((x) => x.id === id);
    if (!i) return;
    assertOrgOwner(db, i.org_id);
    db.invites = db.invites.filter((x) => x.id !== id);
    save(db);
  },

  async adminListOrgs(): Promise<OrgSummary[]> {
    const db = load();
    if (currentUser(db).role !== "super_admin") throw new Error("Platform admin only.");
    return db.orgs.map((o) => ({ ...o, store_count: db.stores.filter((s) => s.org_id === o.id).length }));
  },

  async adminCreateOrg({ name, ownerLoginId, storeName, phone, address, validTill }) {
    const db = load();
    if (currentUser(db).role !== "super_admin") throw new Error("Platform admin only.");
    if (!name.trim()) throw new Error("Business name is required.");
    const orgId = uid("org");
    db.orgs.push({ id: orgId, name: name.trim(), owner_id: null, plan: "standard", subscription_status: "active", valid_till: validTill, created_at: new Date().toISOString() });
    const sid = uid("store");
    db.stores.push({ id: sid, org_id: orgId, code: "S1", name: storeName.trim() || name.trim(), slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${sid.slice(-4)}`, logo_url: null, phone, address, upi_id: null, whatsapp_enabled: false, whatsapp_provider: "AiSensy", created_at: new Date().toISOString() });
    // Demo has no real accounts, so the owner is kept as a pending invite under whatever login ID was typed.
    db.invites.push({ id: uid("inv"), org_id: orgId, shop_id: null, email: ownerLoginId.trim().toLowerCase(), role: "owner" });
    save(db);
    return "created";
  },

  async adminUpdateOrg(id, patch) {
    const db = load();
    if (currentUser(db).role !== "super_admin") throw new Error("Platform admin only.");
    const o = db.orgs.find((x) => x.id === id);
    if (!o) throw new Error("Business not found.");
    o.name = patch.name; o.plan = patch.plan; o.subscription_status = patch.status; o.valid_till = patch.validTill;
    save(db);
  },

  async adminListStores() {
    const db = load();
    if (currentUser(db).role !== "super_admin") throw new Error("Platform admin only.");
    return db.stores.map((s) => ({
      id: s.id, org_id: s.org_id, org_name: db.orgs.find((o) => o.id === s.org_id)?.name ?? "",
      code: s.code, name: s.name, slug: s.slug, logo_url: s.logo_url, phone: s.phone, address: s.address,
      upi_id: s.upi_id, whatsapp_enabled: s.whatsapp_enabled, created_at: s.created_at,
    }));
  },

  async adminOverview() {
    const db = load();
    if (currentUser(db).role !== "super_admin") throw new Error("Platform admin only.");
    return overviewFromRecords({
      now: new Date(),
      orgs: db.orgs,
      stores: db.stores,
      plans: DEMO_PLANS,
      orders: db.orders,
      payments: db.payments,
    });
  },
};

/** Demo has no plan records, so subscription income is priced from these. */
const DEMO_PLANS = [
  { id: "plan-starter", name: "starter", price: 499, duration_days: 30 },
  { id: "plan-standard", name: "standard", price: 999, duration_days: 30 },
];
