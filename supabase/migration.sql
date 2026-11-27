-- ============================================
-- WashDesk Database Schema Migration
-- Multi-tenant Laundry & Dry Cleaning SaaS
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. SHOPS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS public.shops (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT DEFAULT '/image_5.png',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  upi_id TEXT,
  whatsapp_api_key TEXT,
  whatsapp_provider TEXT NOT NULL DEFAULT 'AiSensy',
  subscription_status TEXT NOT NULL DEFAULT 'active' CHECK (subscription_status IN ('active', 'expired')),
  valid_till DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- 2. USERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  shop_id UUID REFERENCES public.shops(id) ON DELETE SET NULL,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('super_admin', 'shop_admin', 'staff')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- 3. SERVICE_ITEMS TABLE (Rate List)
-- ============================================
CREATE TABLE IF NOT EXISTS public.service_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('Dry Clean', 'Steam Press', 'Wash & Fold', 'Wash & Iron', 'Stain Removal', 'Express Wash')),
  price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  icon_name TEXT NOT NULL DEFAULT 'shirt',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- 4. CUSTOMERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  UNIQUE (shop_id, phone)
);

-- ============================================
-- 5. ORDERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  order_number INTEGER NOT NULL,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  advance_paid NUMERIC(10, 2) NOT NULL DEFAULT 0,
  balance_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'Partial', 'Paid')),
  order_status TEXT NOT NULL DEFAULT 'Received' CHECK (order_status IN ('Received', 'Processing', 'Ready', 'Delivered')),
  delivery_date TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '48 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (shop_id, order_number)
);

-- ============================================
-- Auto-incrementing order numbers per shop
-- ============================================
CREATE OR REPLACE FUNCTION public.get_next_order_number(p_shop_id UUID)
RETURNS INTEGER AS $$
DECLARE
  next_num INTEGER;
BEGIN
  SELECT COALESCE(MAX(order_number), 1000) + 1
  INTO next_num
  FROM public.orders
  WHERE shop_id = p_shop_id;
  RETURN next_num;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- Trigger to auto-set order_number on insert
-- ============================================
CREATE OR REPLACE FUNCTION public.set_order_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = 0 THEN
    NEW.order_number := public.get_next_order_number(NEW.shop_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_set_order_number ON public.orders;
CREATE TRIGGER trigger_set_order_number
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_order_number();

-- ============================================
-- Auto-calculate balance on insert/update
-- ============================================
CREATE OR REPLACE FUNCTION public.calc_balance()
RETURNS TRIGGER AS $$
BEGIN
  NEW.balance_amount := NEW.total_amount - NEW.advance_paid;
  IF NEW.balance_amount <= 0 THEN
    NEW.balance_amount := 0;
    NEW.payment_status := 'Paid';
  ELSIF NEW.advance_paid > 0 THEN
    NEW.payment_status := 'Partial';
  ELSE
    NEW.payment_status := 'Unpaid';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_calc_balance ON public.orders;
CREATE TRIGGER trigger_calc_balance
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.calc_balance();

-- ============================================
-- RLS POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Helper function: get current user's shop_id
CREATE OR REPLACE FUNCTION public.get_user_shop_id()
RETURNS UUID AS $$
  SELECT shop_id FROM public.users WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Helper function: check if user is super_admin
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'super_admin'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- SHOPS: super_admin full access; shop members read own shop
CREATE POLICY "Super admins manage all shops" ON public.shops
  FOR ALL USING (public.is_super_admin());
CREATE POLICY "Shop members read own shop" ON public.shops
  FOR SELECT USING (id = public.get_user_shop_id());

-- USERS: super_admin full; shop scope
CREATE POLICY "Super admins manage all users" ON public.users
  FOR ALL USING (public.is_super_admin());
CREATE POLICY "Users read own shop members" ON public.users
  FOR SELECT USING (shop_id = public.get_user_shop_id());
CREATE POLICY "Users can update themselves" ON public.users
  FOR UPDATE USING (id = auth.uid());

-- SERVICE_ITEMS: scoped to shop_id
CREATE POLICY "Super admins manage all services" ON public.service_items
  FOR ALL USING (public.is_super_admin());
CREATE POLICY "Shop members manage own services" ON public.service_items
  FOR ALL USING (shop_id = public.get_user_shop_id());

-- CUSTOMERS: scoped to shop_id
CREATE POLICY "Super admins manage all customers" ON public.customers
  FOR ALL USING (public.is_super_admin());
CREATE POLICY "Shop members manage own customers" ON public.customers
  FOR ALL USING (shop_id = public.get_user_shop_id());

-- ORDERS: scoped to shop_id
CREATE POLICY "Super admins manage all orders" ON public.orders
  FOR ALL USING (public.is_super_admin());
CREATE POLICY "Shop members manage own orders" ON public.orders
  FOR ALL USING (shop_id = public.get_user_shop_id());

-- Public read access for tracking (by slug → shop_id → order_number)
CREATE POLICY "Public can read orders for tracking" ON public.orders
  FOR SELECT USING (true);
CREATE POLICY "Public can read shops for tracking" ON public.shops
  FOR SELECT USING (true);
CREATE POLICY "Public can read customers for tracking" ON public.customers
  FOR SELECT USING (true);

-- ============================================
-- INDEXES for performance
-- ============================================
CREATE INDEX IF NOT EXISTS idx_orders_shop_id ON public.orders(shop_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(order_status);
CREATE INDEX IF NOT EXISTS idx_orders_shop_number ON public.orders(shop_id, order_number);
CREATE INDEX IF NOT EXISTS idx_customers_shop_phone ON public.customers(shop_id, phone);
CREATE INDEX IF NOT EXISTS idx_service_items_shop ON public.service_items(shop_id);
CREATE INDEX IF NOT EXISTS idx_users_shop ON public.users(shop_id);

-- ============================================
-- SEED DATA: Demo shop + services
-- ============================================
INSERT INTO public.shops (id, name, slug, phone, address, upi_id)
VALUES (
  'a0000000-0000-0000-0000-000000000001',
  'WashDesk Demo Laundry',
  'demo',
  '9876543210',
  '123 MG Road, New Delhi',
  'demo@upi'
) ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.service_items (shop_id, item_name, service_type, price, icon_name) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Shirt', 'Dry Clean', 80, 'shirt'),
  ('a0000000-0000-0000-0000-000000000001', 'Trousers', 'Dry Clean', 90, 'ruler'),
  ('a0000000-0000-0000-0000-000000000001', 'Suit (2pc)', 'Dry Clean', 350, 'briefcase'),
  ('a0000000-0000-0000-0000-000000000001', 'Saree', 'Dry Clean', 200, 'ribbon'),
  ('a0000000-0000-0000-0000-000000000001', 'Kurta', 'Dry Clean', 100, 'shirt'),
  ('a0000000-0000-0000-0000-000000000001', 'Blazer', 'Dry Clean', 250, 'briefcase'),
  ('a0000000-0000-0000-0000-000000000001', 'Shirt', 'Steam Press', 30, 'shirt'),
  ('a0000000-0000-0000-0000-000000000001', 'Trousers', 'Steam Press', 35, 'ruler'),
  ('a0000000-0000-0000-0000-000000000001', 'Saree', 'Steam Press', 60, 'ribbon'),
  ('a0000000-0000-0000-0000-000000000001', 'Kurta', 'Steam Press', 35, 'shirt'),
  ('a0000000-0000-0000-0000-000000000001', 'Bedsheet', 'Wash & Fold', 60, 'bed-double'),
  ('a0000000-0000-0000-0000-000000000001', 'Blanket', 'Wash & Fold', 150, 'cloud'),
  ('a0000000-0000-0000-0000-000000000001', 'Curtain (per panel)', 'Wash & Fold', 120, 'panel-left'),
  ('a0000000-0000-0000-0000-000000000001', 'Towel', 'Wash & Fold', 30, 'bath')
ON CONFLICT DO NOTHING;
