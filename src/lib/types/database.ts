// Domain types. DB table `shops` == "Store" in the UI.
import type { DeliverySettings, LatLng } from "@/lib/delivery";

export type SubscriptionStatus = "active" | "expired";
export type UserRole = "super_admin" | "shop_admin" | "staff"; // legacy column; only super_admin matters now
export type Role = "owner" | "manager" | "cashier" | "operator";

export type ServiceType =
  | "Dry Clean"
  | "Steam Press"
  | "Wash & Fold"
  | "Wash & Iron"
  | "Stain Removal"
  | "Express Wash";
export const SERVICE_TYPES: ServiceType[] = [
  "Dry Clean",
  "Steam Press",
  "Wash & Fold",
  "Wash & Iron",
  "Stain Removal",
  "Express Wash",
];

export type PaymentStatus = "Unpaid" | "Partial" | "Paid";
export type OrderStatus = "Received" | "Processing" | "Ready" | "Delivered";
export const ORDER_STATUSES: OrderStatus[] = ["Received", "Processing", "Ready", "Delivered"];
export type PaymentMethod = "cash" | "upi" | "card";

export type OrderItem = {
  item_name: string;
  service_type: ServiceType;
  qty: number;
  price: number;
  notes?: string | null;
};

export type Organization = {
  id: string;
  name: string;
  owner_id: string | null;
  plan: string;
  subscription_status: SubscriptionStatus;
  valid_till: string;
  created_at: string;
};

export type Store = {
  id: string;
  org_id: string;
  code: string | null;
  name: string;
  slug: string;
  logo_url: string | null;
  phone: string;
  address: string;
  upi_id: string | null;
  whatsapp_enabled: boolean;
  whatsapp_provider: string;
  /** Shop's map location, used to work out the customer's distance for pick & drop. */
  lat?: number | null;
  lng?: number | null;
  /** Pick & drop charges; missing on older stores (read through deliverySettings()). */
  delivery?: DeliverySettings;
  created_at: string;
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
};

export type Membership = {
  id: string;
  user_id: string;
  org_id: string;
  shop_id: string | null; // null = all stores in the org
  role: Role;
  user?: Pick<User, "id" | "name" | "email">;
};

export type Invite = {
  id: string;
  org_id: string;
  shop_id: string | null;
  email: string;
  role: Role;
};

export type ServiceItem = {
  id: string;
  shop_id: string;
  item_name: string;
  service_type: ServiceType;
  price: number;
  icon_name: string;
  created_at: string;
};

export type Customer = {
  id: string;
  org_id: string;
  shop_id: string;
  phone: string;
  name: string;
  address: string;
  /** "YYYY-MM-DD" */
  dob?: string | null;
};

/** "customer" = sent with the request, "pickup" = when the shop took the clothes, "drop" = when it returned them. */
export type OrderPhoto = { id: string; stage: "customer" | "pickup" | "drop"; url: string; created_at: string };

export type Order = {
  id: string;
  shop_id: string;
  order_number: number;
  public_token?: string;
  customer_id: string;
  items: OrderItem[];
  total_amount: number;
  advance_paid: number;
  balance_amount: number;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  delivery_date: string;
  created_at: string;
  customer?: Customer;
  /** Demo mode only: the customer request this order came from. */
  request_id?: string | null;
} & OrderDelivery;

/** Extras on an order. total_amount = items + delivery_fee + express_fee - discount. Missing on older orders. */
export type OrderDelivery = {
  pickup?: boolean;
  express?: boolean;
  distance_km?: number | null;
  delivery_fee?: number;
  express_fee?: number;
  discount?: number;
  /** Number of "returned" photos. */
  drop_photos?: number;
};

export type Payment = {
  id: string;
  shop_id: string;
  order_id: string;
  amount: number;
  method: PaymentMethod;
  received_by: string | null;
  created_at: string;
};

export type OrderEvent = {
  id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string | null;
  created_at: string;
};

export type RequestStatus = "new" | "converted" | "dismissed";
export type RequestItem = { service_id: string; item_name: string; service_type: ServiceType; qty: number; price: number };
/** An order a customer sent from the public order page, waiting for staff to turn it into a real order. */
export type OrderRequest = {
  id: string;
  shop_id: string;
  name: string;
  phone: string;
  address: string;
  pickup: boolean;
  note: string;
  items: RequestItem[];
  /** Clothes only; delivery_fee and express_fee come on top. */
  est_total: number;
  status: RequestStatus;
  order_id?: string | null;
  created_at: string;
  express?: boolean;
  /** Customer's GPS location, when they shared it. */
  location?: LatLng | null;
  distance_km?: number | null;
  /** null = distance unknown or too far: the shop confirms the charge. */
  delivery_fee?: number | null;
  express_fee?: number;
  public_token?: string | null;
  dob?: string | null;
  /** Delivery date the customer asked for, "YYYY-MM-DD". */
  wanted_date?: string | null;
  photos?: OrderPhoto[];
};

/** What the public customer order page may know about a store (see get_public_store). */
export type PublicStorePayload = {
  shop: Pick<Store, "name" | "slug" | "logo_url" | "address" | "phone"> & {
    location: LatLng | null;
    delivery: DeliverySettings;
  };
  services: Pick<ServiceItem, "id" | "item_name" | "service_type" | "price" | "icon_name">[];
};

export type Plan = {
  id: string;
  name: string;
  price: number;
  duration_days: number;
  max_stores: number;
  max_orders_per_month: number;
  features: string[];
  is_active: boolean;
  created_at: string;
};

export type AdminStore = {
  id: string;
  org_id: string;
  org_name: string;
  code: string | null;
  name: string;
  slug: string;
  logo_url: string | null;
  phone: string;
  address: string;
  upi_id: string | null;
  whatsapp_enabled: boolean;
  created_at: string;
};

/** Legacy alias */
export type Shop = Store;
