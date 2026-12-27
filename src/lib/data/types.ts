import type {
  Customer,
  Invite,
  Membership,
  Order,
  OrderEvent,
  OrderPhoto,
  OrderStatus,
  Organization,
  OrderRequest,
  Payment,
  PaymentMethod,
  PaymentStatus,
  PhotoStage,
  RequestStatus,
  Role,
  ServiceItem,
  ServiceType,
  Store,
  User,
} from "@/lib/types/database";
import type { AdminStore } from "@/lib/types/database";
import type { PhotoPage } from "@/lib/photo-groups";
import type { AdminOverview } from "@/lib/admin-overview";

/** Everything the app needs to know about the signed-in person. */
export interface SessionData {
  user: User;
  isSuperAdmin: boolean;
  org: Organization | null;
  stores: Store[]; // only stores this user can access
  memberships: Membership[];
}

export interface OrderQuery {
  storeIds: string[];
  status?: OrderStatus | "all";
  payment?: PaymentStatus | "due" | "all";
  overdueOnly?: boolean;
  search?: string;
  limit: number;
  offset: number;
}

export interface OrderPage {
  orders: Order[];
  total: number;
  counts: Record<OrderStatus | "all", number>;
}

export interface CreateOrderInput {
  storeId: string;
  phone: string;
  name: string;
  address: string;
  items: { service_id: string; qty: number; notes?: string }[];
  advance: number;
  method: PaymentMethod;
  deliveryDate: string; // ISO
  createdAt: string; // ISO
  /** Home pick & drop; the charge is worked out from the store's delivery settings. */
  pickup?: boolean;
  express?: boolean;
  distanceKm?: number | null;
  /** Customer's date of birth (YYYY-MM-DD). Empty leaves the saved one as it is. */
  dob?: string;
}

/** What a bag photo belongs to: an order, or a customer request that is not an order yet. */
export type PhotoOwner = "order" | "request";

export interface OrderDetail {
  order: Order;
  store: Store;
  payments: Payment[];
  events: OrderEvent[];
}

export interface DashboardStats {
  orders_today: number;
  ready: number;
  in_progress: number;
  overdue: number;
  collected_today: number;
  dues_total: number;
}

export interface ReportData {
  collected: number;
  orders_count: number;
  orders_value: number;
  dues_total: number;
  by_day: { day: string; collected: number }[];
  by_store: {
    shop_id: string;
    name: string;
    collected: number;
    orders_count: number;
    orders_value: number;
    dues: number;
  }[];
  by_service: { service_type: ServiceType; qty: number; amount: number }[];
  top_items: { item_name: string; qty: number; amount: number }[];
}

export interface CustomerSummary {
  customer: Customer;
  orders_count: number;
  total_spent: number;
  dues: number;
  last_order_at: string | null;
}

export interface TeamData {
  members: Membership[];
  invites: Invite[];
}

export interface OrgSummary extends Organization {
  store_count: number;
}

export interface NotifyResult {
  method: "api" | "link";
  waUrl?: string;
}

export type StorePatch = Partial<
  Pick<Store, "name" | "phone" | "address" | "upi_id" | "logo_url" | "whatsapp_provider" | "lat" | "lng" | "delivery">
>;

export type ServiceInput = Pick<ServiceItem, "item_name" | "service_type" | "price" | "icon_name">;

/**
 * Single boundary between the UI and storage.
 * Two implementations: mongoRepo (real) and demoRepo (localStorage).
 * Every method throws an Error with a human-readable message on failure.
 */
export interface Repo {
  // session
  loadSession(): Promise<SessionData | null>;
  onboard(input: { orgName: string; storeName: string; phone: string; address: string }): Promise<void>;

  // stores
  createStore(input: { orgId: string; name: string; phone: string; address: string; copyFrom?: string }): Promise<string>;
  updateStore(id: string, patch: StorePatch): Promise<void>;
  renameOrg(orgId: string, name: string): Promise<void>;
  saveWhatsAppKey(storeId: string, key: string | null): Promise<void>;

  // rate list (per store)
  listServices(storeId: string): Promise<ServiceItem[]>;
  addService(storeId: string, input: ServiceInput): Promise<void>;
  updateService(id: string, patch: Partial<ServiceInput>): Promise<void>;
  deleteService(id: string): Promise<void>;

  // customers (org-wide)
  findCustomer(orgId: string, phone: string): Promise<Customer | null>;
  /** birthMonth 1-12 = only customers born in that month, in day order. */
  listCustomers(orgId: string, search: string, limit: number, offset: number, birthMonth?: number): Promise<{ rows: CustomerSummary[]; total: number }>;

  // orders
  listOrders(q: OrderQuery): Promise<OrderPage>;
  getOrderDetail(id: string): Promise<OrderDetail | null>;
  createOrder(input: CreateOrderInput): Promise<{ id: string; order_number: number; public_token: string }>;
  updateOrderStatus(orderId: string, status: OrderStatus): Promise<void>;
  recordPayment(orderId: string, amount: number, method: PaymentMethod): Promise<void>;
  /** WhatsApp link that sends a customer their private "all my orders" link. */
  pastOrdersWaUrl(customerId: string): Promise<string>;
  notifyCustomer(orderId: string, type: "created" | "ready" | "update"): Promise<NotifyResult>;

  // bag photos (one per stage; a photo of a request moves to the order made from it)
  listPhotos(owner: PhotoOwner, ids: string[]): Promise<OrderPhoto[]>;
  /** image = JPEG data URL from shrinkPhoto(). Replaces the earlier photo of that stage until the order is delivered. */
  savePhoto(owner: PhotoOwner, id: string, stage: PhotoStage, image: string): Promise<OrderPhoto>;
  /** Every bag photo of these stores, customer by customer. search = name, mobile or order number. */
  listCustomerPhotos(storeIds: string[], search: string, limit: number, offset: number): Promise<PhotoPage>;

  // customer order requests (from the public order page)
  /** "new" = waiting for staff; "done" = already converted or dismissed. */
  listRequests(storeIds: string[], view: "new" | "done"): Promise<OrderRequest[]>;
  countNewRequests(storeIds: string[]): Promise<number>;
  getRequest(id: string): Promise<OrderRequest | null>;
  setRequestStatus(id: string, status: RequestStatus, orderId?: string): Promise<void>;

  // insights
  getDashboard(storeIds: string[]): Promise<DashboardStats>;
  getReport(storeIds: string[], from: Date, to: Date): Promise<ReportData>;

  // team
  listTeam(orgId: string): Promise<TeamData>;
  addMember(orgId: string, email: string, storeId: string | null, role: Role): Promise<"added" | "invited">;
  removeMember(membershipId: string): Promise<void>;
  removeInvite(inviteId: string): Promise<void>;

  // platform admin
  adminListOrgs(): Promise<OrgSummary[]>;
  adminCreateOrg(input: {
    name: string;
    ownerName: string;
    /** Email, 10-digit mobile or username the owner signs in with. */
    ownerLoginId: string;
    /** Empty only for an email owner, who then signs up or uses Google. */
    ownerPassword: string;
    storeName: string;
    phone: string;
    address: string;
    validTill: string;
  }): Promise<"created" | "linked" | "invited">;
  adminUpdateOrg(
    id: string,
    patch: { name: string; plan: string; status: "active" | "expired"; validTill: string }
  ): Promise<void>;
  /** Every shop on the platform, with its business name. */
  adminListStores(): Promise<AdminStore[]>;
  /** Super Admin dashboard: businesses, subscription income and order revenue. */
  adminOverview(): Promise<AdminOverview>;
}

export type { User };
