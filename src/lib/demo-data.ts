import type { Shop, User, ServiceItem, Customer, Order } from "@/lib/types/database";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      !url.includes("your-project.supabase.co") &&
      !key.includes("your-anon-key")
  );
}

export const DEMO_SHOP: Shop = {
  id: "a0000000-0000-0000-0000-000000000001",
  name: "WashDesk Demo Laundry",
  slug: "demo",
  logo_url: "/image_5.png",
  phone: "9876543210",
  address: "123 MG Road, New Delhi",
  upi_id: "washdesk@upi",
  whatsapp_api_key: null,
  whatsapp_provider: "AiSensy",
  subscription_status: "active",
  valid_till: "2027-12-31",
  created_at: new Date().toISOString(),
};

export const DEMO_USER: User = {
  id: "u0000000-0000-0000-0000-000000000001",
  shop_id: DEMO_SHOP.id,
  name: "Demo Admin",
  email: "demo@washdesk.in",
  role: "super_admin",
  created_at: new Date().toISOString(),
};

export const DEMO_SERVICES: ServiceItem[] = [
  // Dry Clean
  { id: "s1", shop_id: DEMO_SHOP.id, item_name: "Shirt", service_type: "Dry Clean", price: 80, icon_name: "shirt", created_at: "" },
  { id: "s2", shop_id: DEMO_SHOP.id, item_name: "T-Shirt", service_type: "Dry Clean", price: 70, icon_name: "tshirt", created_at: "" },
  { id: "s3", shop_id: DEMO_SHOP.id, item_name: "Saree", service_type: "Dry Clean", price: 200, icon_name: "saree", created_at: "" },
  { id: "s4", shop_id: DEMO_SHOP.id, item_name: "Blazer / Suit", service_type: "Dry Clean", price: 300, icon_name: "blazer", created_at: "" },
  { id: "s5", shop_id: DEMO_SHOP.id, item_name: "Pant / Jeans", service_type: "Dry Clean", price: 90, icon_name: "trouser", created_at: "" },
  { id: "s6", shop_id: DEMO_SHOP.id, item_name: "Curtains", service_type: "Dry Clean", price: 140, icon_name: "curtain", created_at: "" },
  { id: "s7", shop_id: DEMO_SHOP.id, item_name: "Blanket", service_type: "Dry Clean", price: 220, icon_name: "blanket", created_at: "" },
  // Steam Press
  { id: "s8", shop_id: DEMO_SHOP.id, item_name: "Shirt", service_type: "Steam Press", price: 30, icon_name: "shirt", created_at: "" },
  { id: "s9", shop_id: DEMO_SHOP.id, item_name: "T-Shirt", service_type: "Steam Press", price: 25, icon_name: "tshirt", created_at: "" },
  { id: "s10", shop_id: DEMO_SHOP.id, item_name: "Saree", service_type: "Steam Press", price: 60, icon_name: "saree", created_at: "" },
  { id: "s11", shop_id: DEMO_SHOP.id, item_name: "Blazer / Suit", service_type: "Steam Press", price: 90, icon_name: "blazer", created_at: "" },
  { id: "s12", shop_id: DEMO_SHOP.id, item_name: "Pant / Jeans", service_type: "Steam Press", price: 35, icon_name: "trouser", created_at: "" },
  // Wash & Fold
  { id: "s13", shop_id: DEMO_SHOP.id, item_name: "Shirt", service_type: "Wash & Fold", price: 45, icon_name: "shirt", created_at: "" },
  { id: "s14", shop_id: DEMO_SHOP.id, item_name: "T-Shirt", service_type: "Wash & Fold", price: 40, icon_name: "tshirt", created_at: "" },
  { id: "s15", shop_id: DEMO_SHOP.id, item_name: "Pant / Jeans", service_type: "Wash & Fold", price: 55, icon_name: "trouser", created_at: "" },
  { id: "s16", shop_id: DEMO_SHOP.id, item_name: "Curtains", service_type: "Wash & Fold", price: 120, icon_name: "curtain", created_at: "" },
  { id: "s17", shop_id: DEMO_SHOP.id, item_name: "Blanket", service_type: "Wash & Fold", price: 150, icon_name: "blanket", created_at: "" },
  // Wash & Iron
  { id: "s18", shop_id: DEMO_SHOP.id, item_name: "Shirt", service_type: "Wash & Iron", price: 60, icon_name: "shirt", created_at: "" },
  { id: "s19", shop_id: DEMO_SHOP.id, item_name: "T-Shirt", service_type: "Wash & Iron", price: 50, icon_name: "tshirt", created_at: "" },
  { id: "s20", shop_id: DEMO_SHOP.id, item_name: "Pant / Jeans", service_type: "Wash & Iron", price: 65, icon_name: "trouser", created_at: "" },
  { id: "s21", shop_id: DEMO_SHOP.id, item_name: "Saree", service_type: "Wash & Iron", price: 120, icon_name: "saree", created_at: "" },
  // Stain Removal
  { id: "s22", shop_id: DEMO_SHOP.id, item_name: "Shirt", service_type: "Stain Removal", price: 110, icon_name: "shirt", created_at: "" },
  { id: "s23", shop_id: DEMO_SHOP.id, item_name: "Saree", service_type: "Stain Removal", price: 250, icon_name: "saree", created_at: "" },
  { id: "s24", shop_id: DEMO_SHOP.id, item_name: "Blazer / Suit", service_type: "Stain Removal", price: 350, icon_name: "blazer", created_at: "" },
  // Express Wash
  { id: "s25", shop_id: DEMO_SHOP.id, item_name: "Shirt", service_type: "Express Wash", price: 120, icon_name: "shirt", created_at: "" },
  { id: "s26", shop_id: DEMO_SHOP.id, item_name: "T-Shirt", service_type: "Express Wash", price: 100, icon_name: "tshirt", created_at: "" },
  { id: "s27", shop_id: DEMO_SHOP.id, item_name: "Pant / Jeans", service_type: "Express Wash", price: 130, icon_name: "trouser", created_at: "" },
];

export const DEMO_CUSTOMERS: Customer[] = [
  { id: "c1", shop_id: DEMO_SHOP.id, phone: "9811223344", name: "Aarav Sharma", address: "B-14 Hauz Khas" },
  { id: "c2", shop_id: DEMO_SHOP.id, phone: "9822334455", name: "Priya Verma", address: "42 Saket Enclave" },
  { id: "c3", shop_id: DEMO_SHOP.id, phone: "9833445566", name: "Rohan Mehta", address: "18 Vasant Kunj" },
];

const now = Date.now();
const hour = 3600 * 1000;

export const DEMO_ORDERS: Order[] = [
  {
    id: "o1",
    shop_id: DEMO_SHOP.id,
    order_number: 1001,
    customer_id: "c1",
    customer: DEMO_CUSTOMERS[0],
    items: [
      { item_name: "Suit (2pc)", service_type: "Dry Clean", qty: 1, price: 350, notes: "Coffee stain on lapel" },
      { item_name: "Shirt", service_type: "Steam Press", qty: 3, price: 30 },
    ],
    total_amount: 440,
    advance_paid: 200,
    balance_amount: 240,
    payment_status: "Partial",
    order_status: "Processing",
    delivery_date: new Date(now + 36 * hour).toISOString(),
    created_at: new Date(now - 4 * hour).toISOString(),
  },
  {
    id: "o2",
    shop_id: DEMO_SHOP.id,
    order_number: 1002,
    customer_id: "c2",
    customer: DEMO_CUSTOMERS[1],
    items: [
      { item_name: "Saree", service_type: "Dry Clean", qty: 2, price: 200 },
      { item_name: "Blazer", service_type: "Dry Clean", qty: 1, price: 250 },
    ],
    total_amount: 650,
    advance_paid: 0,
    balance_amount: 650,
    payment_status: "Unpaid",
    order_status: "Ready",
    delivery_date: new Date(now + 12 * hour).toISOString(),
    created_at: new Date(now - 24 * hour).toISOString(),
  },
  {
    id: "o3",
    shop_id: DEMO_SHOP.id,
    order_number: 1003,
    customer_id: "c3",
    customer: DEMO_CUSTOMERS[2],
    items: [
      { item_name: "Bedsheet", service_type: "Wash & Fold", qty: 2, price: 60 },
      { item_name: "Blanket", service_type: "Wash & Fold", qty: 1, price: 150 },
    ],
    total_amount: 270,
    advance_paid: 270,
    balance_amount: 0,
    payment_status: "Paid",
    order_status: "Received",
    delivery_date: new Date(now + 48 * hour).toISOString(),
    created_at: new Date(now - 1 * hour).toISOString(),
  },
];

const DEMO_ORDERS_STORAGE_KEY = "washdesk_demo_orders";

export function getDemoOrders(): Order[] {
  if (typeof window === "undefined") return DEMO_ORDERS;
  try {
    const raw = localStorage.getItem(DEMO_ORDERS_STORAGE_KEY);
    if (!raw) return DEMO_ORDERS;
    const parsed = JSON.parse(raw) as Order[];
    return parsed.length > 0 ? parsed : DEMO_ORDERS;
  } catch {
    return DEMO_ORDERS;
  }
}

export function saveDemoOrder(order: Order): void {
  if (typeof window === "undefined") return;
  const current = getDemoOrders();
  const updated = [order, ...current.filter((o) => o.id !== order.id)];
  localStorage.setItem(DEMO_ORDERS_STORAGE_KEY, JSON.stringify(updated));
}

export function updateDemoOrder(order: Order): void {
  if (typeof window === "undefined") return;
  const current = getDemoOrders();
  const exists = current.some((o) => o.id === order.id);
  const updated = exists
    ? current.map((o) => (o.id === order.id ? order : o))
    : [order, ...current];
  localStorage.setItem(DEMO_ORDERS_STORAGE_KEY, JSON.stringify(updated));
}
