import mongoose, { Schema, type Document } from "mongoose";
import { PHOTO_KEEP_DAYS } from "@/lib/photos";

// ---------- User ----------
export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email?: string;
  phone?: string;
  username?: string;
  google_id?: string;
  password?: string;
  role: "super_admin" | "shop_admin" | "staff";
  created_at: Date;
}

// A user signs in with any one of email, 10-digit mobile or username; Google users may have no password.
const UserSchema = new Schema<IUser>({
  name: { type: String, required: true },
  email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
  phone: { type: String, unique: true, sparse: true, trim: true },
  username: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
  google_id: { type: String, unique: true, sparse: true },
  password: { type: String },
  role: { type: String, enum: ["super_admin", "shop_admin", "staff"], default: "staff" },
  created_at: { type: Date, default: Date.now },
});

// ---------- Plan ----------
export interface IPlan extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  price: number;
  duration_days: number;
  max_stores: number;
  max_orders_per_month: number;
  features: string[];
  is_active: boolean;
  created_at: Date;
}

const PlanSchema = new Schema<IPlan>({
  name: { type: String, required: true, unique: true },
  price: { type: Number, required: true, default: 0 },
  duration_days: { type: Number, required: true, default: 30 },
  max_stores: { type: Number, required: true, default: 1 },
  max_orders_per_month: { type: Number, required: true, default: 500 },
  features: [{ type: String }],
  is_active: { type: Boolean, default: true },
  created_at: { type: Date, default: Date.now },
});

// ---------- Organization ----------
export interface IOrganization extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  owner_id: mongoose.Types.ObjectId | null;
  plan: string;
  plan_id: mongoose.Types.ObjectId | null;
  subscription_status: "active" | "expired";
  valid_till: string;
  created_at: Date;
}

const OrganizationSchema = new Schema<IOrganization>({
  name: { type: String, required: true },
  owner_id: { type: Schema.Types.ObjectId, ref: "User", default: null },
  plan: { type: String, default: "standard" },
  plan_id: { type: Schema.Types.ObjectId, ref: "Plan", default: null },
  subscription_status: { type: String, enum: ["active", "expired"], default: "active" },
  valid_till: { type: String, required: true },
  created_at: { type: Date, default: Date.now },
});

// ---------- Store (Shop) ----------
export interface IStore extends Document {
  _id: mongoose.Types.ObjectId;
  org_id: mongoose.Types.ObjectId;
  code: string | null;
  name: string;
  slug: string;
  logo_url: string | null;
  phone: string;
  address: string;
  upi_id: string | null;
  whatsapp_enabled: boolean;
  whatsapp_provider: string;
  whatsapp_api_key: string | null;
  lat: number | null;
  lng: number | null;
  delivery: Record<string, unknown> | null;
  created_at: Date;
}

const StoreSchema = new Schema<IStore>({
  org_id: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  code: { type: String, default: null },
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  logo_url: { type: String, default: null },
  // Optional when a business is created; the shop fills them in Settings.
  phone: { type: String, default: "" },
  address: { type: String, default: "" },
  upi_id: { type: String, default: null },
  whatsapp_enabled: { type: Boolean, default: false },
  whatsapp_provider: { type: String, default: "AiSensy" },
  whatsapp_api_key: { type: String, default: null },
  // Pick & drop: shop location + charges (read through deliverySettings(), older stores have none).
  lat: { type: Number, default: null },
  lng: { type: Number, default: null },
  delivery: { type: Schema.Types.Mixed, default: null },
  created_at: { type: Date, default: Date.now },
});

// ---------- Membership ----------
export interface IMembership extends Document {
  _id: mongoose.Types.ObjectId;
  user_id: mongoose.Types.ObjectId;
  org_id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId | null;
  role: "owner" | "manager" | "cashier" | "operator";
}

const MembershipSchema = new Schema<IMembership>({
  user_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
  org_id: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", default: null },
  role: { type: String, enum: ["owner", "manager", "cashier", "operator"], required: true },
});

// ---------- Invite ----------
export interface IInvite extends Document {
  _id: mongoose.Types.ObjectId;
  org_id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId | null;
  email: string;
  role: "owner" | "manager" | "cashier" | "operator";
}

const InviteSchema = new Schema<IInvite>({
  org_id: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", default: null },
  email: { type: String, required: true },
  role: { type: String, enum: ["owner", "manager", "cashier", "operator"], required: true },
});

// ---------- ServiceItem ----------
export interface IServiceItem extends Document {
  _id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId;
  item_name: string;
  service_type: string;
  price: number;
  icon_name: string;
  created_at: Date;
}

const ServiceItemSchema = new Schema<IServiceItem>({
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  item_name: { type: String, required: true },
  service_type: { type: String, required: true },
  price: { type: Number, required: true },
  icon_name: { type: String, default: "shirt" },
  created_at: { type: Date, default: Date.now },
});

// ---------- Customer ----------
export interface ICustomer extends Document {
  _id: mongoose.Types.ObjectId;
  org_id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId;
  phone: string;
  name: string;
  address: string;
  dob: string | null;
  orders_key?: string;
}

const CustomerSchema = new Schema<ICustomer>({
  org_id: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  phone: { type: String, required: true },
  name: { type: String, required: true },
  address: { type: String, default: "" },
  dob: { type: String, default: null }, // YYYY-MM-DD
  // Secret of the customer's "all my orders" link (see customer-key.ts). Absent, not null, until first needed: the index is sparse.
  orders_key: { type: String, unique: true, sparse: true },
});

// ---------- Order ----------
export interface IOrder extends Document {
  _id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId;
  order_number: number;
  public_token: string;
  customer_id: mongoose.Types.ObjectId;
  items: { item_name: string; service_type: string; qty: number; price: number; notes?: string | null }[];
  total_amount: number;
  advance_paid: number;
  balance_amount: number;
  payment_status: "Unpaid" | "Partial" | "Paid";
  order_status: "Received" | "Processing" | "Ready" | "Delivered";
  delivery_date: string;
  pickup: boolean;
  express: boolean;
  distance_km: number | null;
  delivery_fee: number;
  express_fee: number;
  created_at: Date;
}

const OrderItemSchema = new Schema({
  item_name: String,
  service_type: String,
  qty: Number,
  price: Number,
  notes: { type: String, default: null },
}, { _id: false });

const OrderSchema = new Schema<IOrder>({
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  order_number: { type: Number, required: true },
  public_token: { type: String, required: true },
  customer_id: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
  items: [OrderItemSchema],
  total_amount: { type: Number, required: true },
  advance_paid: { type: Number, default: 0 },
  balance_amount: { type: Number, required: true },
  payment_status: { type: String, enum: ["Unpaid", "Partial", "Paid"], default: "Unpaid" },
  order_status: { type: String, enum: ["Received", "Processing", "Ready", "Delivered"], default: "Received" },
  delivery_date: { type: String, required: true },
  // Home pick & drop. total_amount already includes delivery_fee + express_fee.
  pickup: { type: Boolean, default: false },
  express: { type: Boolean, default: false },
  distance_km: { type: Number, default: null },
  delivery_fee: { type: Number, default: 0 },
  express_fee: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now },
});
OrderSchema.index({ customer_id: 1, created_at: -1 }); // a customer's past orders

// ---------- Payment ----------
export interface IPayment extends Document {
  _id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId;
  order_id: mongoose.Types.ObjectId;
  amount: number;
  method: "cash" | "upi" | "card";
  received_by: string | null;
  created_at: Date;
}

const PaymentSchema = new Schema<IPayment>({
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  order_id: { type: Schema.Types.ObjectId, ref: "Order", required: true },
  amount: { type: Number, required: true },
  method: { type: String, enum: ["cash", "upi", "card"], required: true },
  received_by: { type: String, default: null },
  created_at: { type: Date, default: Date.now },
});

// ---------- OrderEvent ----------
export interface IOrderEvent extends Document {
  _id: mongoose.Types.ObjectId;
  order_id: mongoose.Types.ObjectId;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  created_at: Date;
}

const OrderEventSchema = new Schema<IOrderEvent>({
  order_id: { type: Schema.Types.ObjectId, ref: "Order", required: true },
  from_status: { type: String, default: null },
  to_status: { type: String, required: true },
  changed_by: { type: String, default: null },
  created_at: { type: Date, default: Date.now },
});

// ---------- OrderRequest ----------
export interface IOrderRequest extends Document {
  _id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId;
  name: string;
  phone: string;
  address: string;
  pickup: boolean;
  note: string;
  items: { service_id: string; item_name: string; service_type: string; qty: number; price: number }[];
  est_total: number;
  status: "new" | "converted" | "dismissed";
  order_id: mongoose.Types.ObjectId | null;
  express: boolean;
  location: { lat: number; lng: number } | null;
  distance_km: number | null;
  delivery_fee: number | null;
  express_fee: number;
  dob: string;
  delivery_date: string;
  created_at: Date;
}

const RequestItemSchema = new Schema({
  service_id: String,
  item_name: String,
  service_type: String,
  qty: Number,
  price: Number,
}, { _id: false });

const OrderRequestSchema = new Schema<IOrderRequest>({
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  name: { type: String, required: true },
  phone: { type: String, required: true },
  address: { type: String, default: "" },
  pickup: { type: Boolean, default: false },
  note: { type: String, default: "" },
  items: [RequestItemSchema],
  est_total: { type: Number, default: 0 },
  status: { type: String, enum: ["new", "converted", "dismissed"], default: "new" },
  order_id: { type: Schema.Types.ObjectId, ref: "Order", default: null },
  express: { type: Boolean, default: false },
  location: { type: new Schema({ lat: Number, lng: Number }, { _id: false }), default: null },
  distance_km: { type: Number, default: null },
  delivery_fee: { type: Number, default: null }, // null = shop confirms the charge
  express_fee: { type: Number, default: 0 },
  dob: { type: String, default: "" }, // YYYY-MM-DD
  delivery_date: { type: String, default: "" }, // YYYY-MM-DD, the day the customer asked for
  created_at: { type: Date, default: Date.now },
});

// ---------- OrderPhoto (the customer's bag at pickup and at delivery) ----------
export interface IOrderPhoto extends Document {
  _id: mongoose.Types.ObjectId;
  shop_id: mongoose.Types.ObjectId;
  order_id: mongoose.Types.ObjectId | null;
  request_id: mongoose.Types.ObjectId | null;
  stage: "pickup" | "delivery";
  data: Buffer;
  taken_by: string | null;
  created_at: Date;
}

const OrderPhotoSchema = new Schema<IOrderPhoto>({
  shop_id: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  order_id: { type: Schema.Types.ObjectId, ref: "Order", default: null, index: true },
  request_id: { type: Schema.Types.ObjectId, ref: "OrderRequest", default: null, index: true },
  stage: { type: String, enum: ["pickup", "delivery"], required: true },
  data: { type: Buffer, required: true }, // JPEG
  taken_by: { type: String, default: null },
  // MongoDB deletes the photo by itself this long after it was taken.
  created_at: { type: Date, default: Date.now, expires: PHOTO_KEEP_DAYS * 24 * 60 * 60 },
});
// Holds everything the "Bag photos" list needs, so listing never reads the pictures from disk.
OrderPhotoSchema.index({ shop_id: 1, order_id: 1, request_id: 1, stage: 1, created_at: 1, _id: 1 });

// ---------- Counter (for auto-incrementing order numbers per store) ----------
export interface ICounter {
  _id: string;
  seq: number;
}

const CounterSchema = new Schema<ICounter>({
  _id: String,
  seq: { type: Number, default: 0 },
});

// ---------- Export models ----------
export const User = mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
export const Plan = mongoose.models.Plan || mongoose.model<IPlan>("Plan", PlanSchema);
export const Organization = mongoose.models.Organization || mongoose.model<IOrganization>("Organization", OrganizationSchema);
export const Store = mongoose.models.Store || mongoose.model<IStore>("Store", StoreSchema);
export const Membership = mongoose.models.Membership || mongoose.model<IMembership>("Membership", MembershipSchema);
export const Invite = mongoose.models.Invite || mongoose.model<IInvite>("Invite", InviteSchema);
export const ServiceItem = mongoose.models.ServiceItem || mongoose.model<IServiceItem>("ServiceItem", ServiceItemSchema);
export const Customer = mongoose.models.Customer || mongoose.model<ICustomer>("Customer", CustomerSchema);
export const Order = mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);
export const Payment = mongoose.models.Payment || mongoose.model<IPayment>("Payment", PaymentSchema);
export const OrderEvent = mongoose.models.OrderEvent || mongoose.model<IOrderEvent>("OrderEvent", OrderEventSchema);
export const OrderRequest = mongoose.models.OrderRequest || mongoose.model<IOrderRequest>("OrderRequest", OrderRequestSchema);
export const OrderPhoto = mongoose.models.OrderPhoto || mongoose.model<IOrderPhoto>("OrderPhoto", OrderPhotoSchema);
export const Counter = mongoose.models.Counter || mongoose.model<ICounter>("Counter", CounterSchema);
