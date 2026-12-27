import type { Order, PublicStorePayload, ServiceType, Store } from "@/lib/types/database";

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI || process.env.NEXT_PUBLIC_MONGODB_CONFIGURED);
}

/** Static sample used only by the public /track/demo/* page when MongoDB is not configured. */
export const DEMO_TRACKING_STORE: Store = {
  id: "demo-store-1",
  org_id: "demo-org-1",
  code: "S1",
  name: "SparkClean — Hauz Khas",
  slug: "demo",
  logo_url: null,
  phone: "9352283569",
  address: "12 Hauz Khas Village, New Delhi",
  upi_id: "sparkclean@upi",
  whatsapp_enabled: false,
  whatsapp_provider: "AiSensy",
  created_at: "",
};

const h = 3600 * 1000;
const now = Date.now();

export const DEMO_TRACKING_ORDERS: Order[] = [
  {
    id: "t1",
    shop_id: "demo-store-1",
    order_number: 1001,
    customer_id: "c1",
    customer: { id: "c1", org_id: "demo-org-1", shop_id: "demo-store-1", phone: "9811223344", name: "Aarav Sharma", address: "" },
    items: [
      { item_name: "Blazer / Suit", service_type: "Dry Clean", qty: 1, price: 300, notes: "Coffee stain on lapel" },
      { item_name: "Shirt", service_type: "Steam Press", qty: 3, price: 30 },
    ],
    total_amount: 390,
    advance_paid: 200,
    balance_amount: 190,
    payment_status: "Partial",
    order_status: "Processing",
    delivery_date: new Date(now + 36 * h).toISOString(),
    created_at: new Date(now - 4 * h).toISOString(),
  },
];

/** Demo rate list. demo-repo seeds every demo store from this; demo store 1 gets ids `svc-0-<index>`. */
export const DEMO_CATALOG: [ServiceType, string, number, string][] = [
  ["Dry Clean", "Shirt", 80, "shirt"],
  ["Dry Clean", "T-Shirt", 70, "tshirt"],
  ["Dry Clean", "Saree", 200, "saree"],
  ["Dry Clean", "Blazer / Suit", 300, "blazer"],
  ["Dry Clean", "Pant / Jeans", 90, "trouser"],
  ["Dry Clean", "Curtains", 140, "curtain"],
  ["Dry Clean", "Blanket", 220, "blanket"],
  ["Steam Press", "Shirt", 30, "shirt"],
  ["Steam Press", "T-Shirt", 25, "tshirt"],
  ["Steam Press", "Saree", 60, "saree"],
  ["Steam Press", "Pant / Jeans", 35, "trouser"],
  ["Wash & Fold", "Shirt", 45, "shirt"],
  ["Wash & Fold", "T-Shirt", 40, "tshirt"],
  ["Wash & Fold", "Pant / Jeans", 55, "trouser"],
  ["Wash & Fold", "Blanket", 150, "blanket"],
  ["Wash & Iron", "Shirt", 60, "shirt"],
  ["Wash & Iron", "Pant / Jeans", 65, "trouser"],
  ["Wash & Iron", "Saree", 120, "saree"],
  ["Stain Removal", "Shirt", 110, "shirt"],
  ["Stain Removal", "Saree", 250, "saree"],
  ["Express Wash", "Shirt", 120, "shirt"],
  ["Express Wash", "T-Shirt", 100, "tshirt"],
];

/** In demo mode only the first shop has public pages; the other sample shops exist only in the browser. */
export const hasPublicPages = (slug: string, demoMode: boolean) => !demoMode || slug === DEMO_TRACKING_STORE.slug;

/** Same items/ids as demo store 1, so the public /order/demo page and the demo POS agree. */
export const DEMO_PUBLIC_SERVICES: PublicStorePayload["services"] = DEMO_CATALOG.map(([service_type, item_name, price, icon_name], i) => ({
  id: `svc-0-${i}`, item_name, service_type, price, icon_name,
}));
