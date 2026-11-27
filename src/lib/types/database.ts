export type SubscriptionStatus = "active" | "expired";
export type UserRole = "super_admin" | "shop_admin" | "staff";
export type ServiceType =
  | "Dry Clean"
  | "Steam Press"
  | "Wash & Fold"
  | "Wash & Iron"
  | "Stain Removal"
  | "Express Wash";
export type PaymentStatus = "Unpaid" | "Partial" | "Paid";
export type OrderStatus = "Received" | "Processing" | "Ready" | "Delivered";

export type OrderItem = {
  item_name: string;
  service_type: ServiceType;
  qty: number;
  price: number;
  notes?: string;
};

export type Shop = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  phone: string;
  address: string;
  upi_id: string | null;
  whatsapp_api_key: string | null;
  whatsapp_provider: string;
  subscription_status: SubscriptionStatus;
  valid_till: string;
  created_at: string;
};

export type User = {
  id: string;
  shop_id: string | null;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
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
  shop_id: string;
  phone: string;
  name: string;
  address: string;
};

export type Order = {
  id: string;
  shop_id: string;
  order_number: number;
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
};

export type Database = {
  public: {
    Tables: {
      shops: {
        Row: Shop;
        Insert: Omit<Shop, "id" | "created_at" | "logo_url" | "whatsapp_api_key"> & {
          id?: string;
          created_at?: string;
          logo_url?: string | null;
          whatsapp_api_key?: string | null;
        };
        Update: Partial<Omit<Shop, "id">>;
        Relationships: [];
      };
      users: {
        Row: User;
        Insert: Omit<User, "created_at"> & { created_at?: string };
        Update: Partial<Omit<User, "id">>;
        Relationships: [];
      };
      service_items: {
        Row: ServiceItem;
        Insert: Omit<ServiceItem, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<ServiceItem, "id">>;
        Relationships: [];
      };
      customers: {
        Row: Customer;
        Insert: Omit<Customer, "id"> & { id?: string };
        Update: Partial<Omit<Customer, "id">>;
        Relationships: [];
      };
      orders: {
        Row: Order;
        Insert: Omit<
          Order,
          "id" | "created_at" | "order_number" | "balance_amount" | "payment_status" | "order_status" | "customer"
        > & {
          id?: string;
          created_at?: string;
          order_number?: number;
          balance_amount?: number;
          payment_status?: PaymentStatus;
          order_status?: OrderStatus;
        };
        Update: Partial<Omit<Order, "id" | "customer">>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_next_order_number: {
        Args: { p_shop_id: string };
        Returns: number;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
