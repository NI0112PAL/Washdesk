-- ============================================
-- WashDesk 003: Organizations, stores, roles
-- Run AFTER 002_foundation.sql
-- NOTE: the table `shops` IS the "store" (branch). Name kept so 002 keeps working.
-- ============================================

-- --------------------------------------------
-- 1. Organizations (the paying business) + memberships + invites
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  plan TEXT NOT NULL DEFAULT 'standard',
  subscription_status TEXT NOT NULL DEFAULT 'active' CHECK (subscription_status IN ('active', 'expired')),
  valid_till DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS code TEXT;

-- Backfill: every existing shop becomes its own organization
DO $$
DECLARE s RECORD; v_org UUID;
BEGIN
  FOR s IN SELECT * FROM public.shops WHERE org_id IS NULL LOOP
    INSERT INTO public.organizations (name, subscription_status, valid_till)
    VALUES (s.name, s.subscription_status, s.valid_till)
    RETURNING id INTO v_org;
    UPDATE public.shops SET org_id = v_org WHERE id = s.id;
  END LOOP;
END $$;
ALTER TABLE public.shops ALTER COLUMN org_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_shops_org ON public.shops(org_id);

CREATE TABLE IF NOT EXISTS public.memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shop_id UUID REFERENCES public.shops(id) ON DELETE CASCADE, -- NULL = all stores of the org
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier', 'operator')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_memberships
  ON public.memberships (user_id, org_id, COALESCE(shop_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS idx_memberships_user ON public.memberships(user_id);

CREATE TABLE IF NOT EXISTS public.invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shop_id UUID REFERENCES public.shops(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier', 'operator')),
  invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_invites
  ON public.invites (org_id, lower(email), COALESCE(shop_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- Backfill memberships from the old users.shop_id / users.role
INSERT INTO public.memberships (user_id, org_id, shop_id, role)
SELECT u.id, s.org_id,
       CASE WHEN u.role = 'shop_admin' THEN NULL ELSE s.id END,
       CASE WHEN u.role = 'shop_admin' THEN 'owner' ELSE 'cashier' END
FROM public.users u JOIN public.shops s ON s.id = u.shop_id
WHERE u.role <> 'super_admin'
ON CONFLICT DO NOTHING;

UPDATE public.organizations o
SET owner_id = (SELECT m.user_id FROM public.memberships m
                WHERE m.org_id = o.id AND m.role = 'owner' LIMIT 1)
WHERE owner_id IS NULL;

-- --------------------------------------------
-- 2. Customers become organization-wide
-- --------------------------------------------
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;
UPDATE public.customers c SET org_id = s.org_id FROM public.shops s WHERE s.id = c.shop_id AND c.org_id IS NULL;
ALTER TABLE public.customers ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_shop_id_phone_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_org_phone ON public.customers(org_id, phone);
CREATE INDEX IF NOT EXISTS idx_customers_org ON public.customers(org_id);

-- --------------------------------------------
-- 3. Permission helpers
-- --------------------------------------------
CREATE OR REPLACE FUNCTION public.my_org_ids()
RETURNS SETOF UUID LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT DISTINCT org_id FROM public.memberships WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.my_shop_ids()
RETURNS SETOF UUID LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT DISTINCT s.id FROM public.shops s
  JOIN public.memberships m ON m.org_id = s.org_id AND (m.shop_id IS NULL OR m.shop_id = s.id)
  WHERE m.user_id = auth.uid();
$$;

-- Highest role of the caller in a store (NULL if none)
CREATE OR REPLACE FUNCTION public.shop_role(p_shop UUID)
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT m.role FROM public.memberships m
  JOIN public.shops s ON s.org_id = m.org_id AND s.id = p_shop
  WHERE m.user_id = auth.uid() AND (m.shop_id IS NULL OR m.shop_id = p_shop)
  ORDER BY CASE m.role WHEN 'owner' THEN 1 WHEN 'manager' THEN 2 WHEN 'cashier' THEN 3 ELSE 4 END
  LIMIT 1;
$$;

-- perm: 'view' (any role) | 'sell' (owner/manager/cashier) | 'manage' (owner/manager) | 'owner'
CREATE OR REPLACE FUNCTION public.shop_can(p_shop UUID, p_perm TEXT)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT public.is_super_admin() OR COALESCE(
    CASE p_perm
      WHEN 'view'   THEN public.shop_role(p_shop) IS NOT NULL
      WHEN 'sell'   THEN public.shop_role(p_shop) IN ('owner', 'manager', 'cashier')
      WHEN 'manage' THEN public.shop_role(p_shop) IN ('owner', 'manager')
      WHEN 'owner'  THEN public.shop_role(p_shop) = 'owner'
      ELSE false
    END, false);
$$;

CREATE OR REPLACE FUNCTION public.is_org_owner(p_org UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1 FROM public.memberships
    WHERE user_id = auth.uid() AND org_id = p_org AND role = 'owner' AND shop_id IS NULL);
$$;

CREATE OR REPLACE FUNCTION public.org_mate_ids()
RETURNS SETOF UUID LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT DISTINCT user_id FROM public.memberships WHERE org_id IN (SELECT public.my_org_ids());
$$;

-- Subscription now lives on the organization
CREATE OR REPLACE FUNCTION public.shop_is_active(p_shop_id UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT o.subscription_status = 'active' AND o.valid_till >= CURRENT_DATE
     FROM public.shops s JOIN public.organizations o ON o.id = s.org_id WHERE s.id = p_shop_id),
    false);
$$;

-- --------------------------------------------
-- 4. RLS rewrite
-- --------------------------------------------
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;

-- drop old (single-shop) policies
DROP POLICY IF EXISTS "Super admins manage all shops" ON public.shops;
DROP POLICY IF EXISTS "Shop members read own shop" ON public.shops;
DROP POLICY IF EXISTS "Users read own shop members" ON public.users;
DROP POLICY IF EXISTS "Super admins manage all services" ON public.service_items;
DROP POLICY IF EXISTS "Shop members manage own services" ON public.service_items;
DROP POLICY IF EXISTS "Super admins manage all customers" ON public.customers;
DROP POLICY IF EXISTS "Shop members manage own customers" ON public.customers;
DROP POLICY IF EXISTS "Super admins manage all orders" ON public.orders;
DROP POLICY IF EXISTS "Shop members manage own orders" ON public.orders;
DROP POLICY IF EXISTS "Super admins manage all payments" ON public.payments;
DROP POLICY IF EXISTS "Shop members read own payments" ON public.payments;
DROP POLICY IF EXISTS "Super admins read all order events" ON public.order_events;
DROP POLICY IF EXISTS "Shop members read own order events" ON public.order_events;

-- organizations
CREATE POLICY "Members read own org" ON public.organizations
  FOR SELECT USING (id IN (SELECT public.my_org_ids()) OR public.is_super_admin());
CREATE POLICY "Owners rename own org" ON public.organizations
  FOR UPDATE USING (public.is_org_owner(id)) WITH CHECK (public.is_org_owner(id));
REVOKE INSERT, UPDATE, DELETE ON public.organizations FROM authenticated;
GRANT UPDATE (name) ON public.organizations TO authenticated;

-- shops (= stores): writes limited to safe columns; create via RPC
CREATE POLICY "Members read own stores" ON public.shops
  FOR SELECT USING (id IN (SELECT public.my_shop_ids()) OR public.is_super_admin());
CREATE POLICY "Managers update own store" ON public.shops
  FOR UPDATE USING (public.shop_can(id, 'manage')) WITH CHECK (public.shop_can(id, 'manage'));
REVOKE INSERT, UPDATE, DELETE ON public.shops FROM authenticated;
GRANT UPDATE (name, phone, address, upi_id, logo_url, whatsapp_provider) ON public.shops TO authenticated;

-- memberships / invites: read only; changes via RPC
CREATE POLICY "Read own or org memberships" ON public.memberships
  FOR SELECT USING (user_id = auth.uid() OR public.is_org_owner(org_id));
CREATE POLICY "Owners read invites" ON public.invites
  FOR SELECT USING (public.is_org_owner(org_id));
REVOKE INSERT, UPDATE, DELETE ON public.memberships, public.invites FROM authenticated;

-- users: see yourself, org mates, (super admin: everyone)
CREATE POLICY "Read org mates" ON public.users
  FOR SELECT USING (id = auth.uid() OR id IN (SELECT public.org_mate_ids()) OR public.is_super_admin());

-- service_items
CREATE POLICY "Members read services" ON public.service_items
  FOR SELECT USING (shop_id IN (SELECT public.my_shop_ids()) OR public.is_super_admin());
CREATE POLICY "Managers write services" ON public.service_items
  FOR ALL USING (public.shop_can(shop_id, 'manage')) WITH CHECK (public.shop_can(shop_id, 'manage'));

-- customers (org-wide)
CREATE POLICY "Members read org customers" ON public.customers
  FOR SELECT USING (org_id IN (SELECT public.my_org_ids()) OR public.is_super_admin());
CREATE POLICY "Sellers update org customers" ON public.customers
  FOR UPDATE USING (org_id IN (SELECT public.my_org_ids())) WITH CHECK (org_id IN (SELECT public.my_org_ids()));
REVOKE INSERT, DELETE ON public.customers FROM authenticated;

-- orders / payments / events
CREATE POLICY "Members read orders" ON public.orders
  FOR SELECT USING (shop_id IN (SELECT public.my_shop_ids()) OR public.is_super_admin());
CREATE POLICY "Members update order status" ON public.orders
  FOR UPDATE USING (shop_id IN (SELECT public.my_shop_ids())) WITH CHECK (shop_id IN (SELECT public.my_shop_ids()));
CREATE POLICY "Members read payments" ON public.payments
  FOR SELECT USING (shop_id IN (SELECT public.my_shop_ids()) OR public.is_super_admin());
CREATE POLICY "Members read order events" ON public.order_events
  FOR SELECT USING (shop_id IN (SELECT public.my_shop_ids()) OR public.is_super_admin());

-- --------------------------------------------
-- 5. Seed default rate list
-- --------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_default_services(p_shop UUID)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.service_items (shop_id, item_name, service_type, price, icon_name) VALUES
    (p_shop, 'Shirt', 'Dry Clean', 80, 'shirt'),
    (p_shop, 'T-Shirt', 'Dry Clean', 70, 'tshirt'),
    (p_shop, 'Pant / Jeans', 'Dry Clean', 90, 'trouser'),
    (p_shop, 'Blazer / Suit', 'Dry Clean', 300, 'blazer'),
    (p_shop, 'Saree', 'Dry Clean', 200, 'saree'),
    (p_shop, 'Shirt', 'Steam Press', 30, 'shirt'),
    (p_shop, 'Pant / Jeans', 'Steam Press', 35, 'trouser'),
    (p_shop, 'Saree', 'Steam Press', 60, 'saree'),
    (p_shop, 'Shirt', 'Wash & Fold', 45, 'shirt'),
    (p_shop, 'Pant / Jeans', 'Wash & Fold', 55, 'trouser'),
    (p_shop, 'Blanket', 'Wash & Fold', 150, 'blanket'),
    (p_shop, 'Shirt', 'Wash & Iron', 60, 'shirt'),
    (p_shop, 'Pant / Jeans', 'Wash & Iron', 65, 'trouser');
$$;
REVOKE ALL ON FUNCTION public.seed_default_services(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.make_slug(p_name TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE base TEXT; candidate TEXT; i INT := 0;
BEGIN
  base := regexp_replace(lower(COALESCE(p_name, 'store')), '[^a-z0-9]+', '-', 'g');
  base := trim(both '-' from base);
  IF base = '' THEN base := 'store'; END IF;
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM public.shops WHERE slug = candidate) LOOP
    i := i + 1;
    candidate := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4 + i);
  END LOOP;
  RETURN candidate;
END $$;

-- --------------------------------------------
-- 6. Onboarding / store / team RPCs
-- --------------------------------------------
-- First-time signup: create my business + first store
CREATE OR REPLACE FUNCTION public.create_organization(
  p_org_name TEXT, p_store_name TEXT, p_phone TEXT, p_address TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org UUID; v_shop UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You already belong to a business';
  END IF;
  IF length(trim(COALESCE(p_org_name, ''))) < 2 THEN RAISE EXCEPTION 'Business name is required'; END IF;

  INSERT INTO public.organizations (name, owner_id) VALUES (trim(p_org_name), auth.uid()) RETURNING id INTO v_org;
  INSERT INTO public.shops (org_id, name, slug, phone, address, code)
  VALUES (v_org, COALESCE(NULLIF(trim(p_store_name), ''), trim(p_org_name)),
          public.make_slug(COALESCE(NULLIF(trim(p_store_name), ''), p_org_name)),
          COALESCE(p_phone, ''), COALESCE(p_address, ''), 'S1')
  RETURNING id INTO v_shop;
  INSERT INTO public.memberships (user_id, org_id, shop_id, role) VALUES (auth.uid(), v_org, NULL, 'owner');
  PERFORM public.seed_default_services(v_shop);
  RETURN jsonb_build_object('org_id', v_org, 'shop_id', v_shop);
END $$;

CREATE OR REPLACE FUNCTION public.create_store(
  p_org_id UUID, p_name TEXT, p_phone TEXT, p_address TEXT, p_copy_from UUID DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_shop UUID; v_n INT;
BEGIN
  IF NOT public.is_org_owner(p_org_id) THEN RAISE EXCEPTION 'Only the owner can add stores'; END IF;
  IF length(trim(COALESCE(p_name, ''))) < 2 THEN RAISE EXCEPTION 'Store name is required'; END IF;
  SELECT COUNT(*) + 1 INTO v_n FROM public.shops WHERE org_id = p_org_id;
  INSERT INTO public.shops (org_id, name, slug, phone, address, code)
  VALUES (p_org_id, trim(p_name), public.make_slug(p_name), COALESCE(p_phone, ''), COALESCE(p_address, ''), 'S' || v_n)
  RETURNING id INTO v_shop;
  IF p_copy_from IS NOT NULL AND EXISTS (SELECT 1 FROM public.shops WHERE id = p_copy_from AND org_id = p_org_id) THEN
    INSERT INTO public.service_items (shop_id, item_name, service_type, price, icon_name)
    SELECT v_shop, item_name, service_type, price, icon_name FROM public.service_items WHERE shop_id = p_copy_from;
  ELSE
    PERFORM public.seed_default_services(v_shop);
  END IF;
  RETURN v_shop;
END $$;

CREATE OR REPLACE FUNCTION public.add_member(
  p_org_id UUID, p_email TEXT, p_shop_id UUID, p_role TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user UUID; v_email TEXT := lower(trim(p_email));
BEGIN
  IF NOT public.is_org_owner(p_org_id) THEN RAISE EXCEPTION 'Only the owner can manage the team'; END IF;
  IF p_role NOT IN ('owner', 'manager', 'cashier', 'operator') THEN RAISE EXCEPTION 'Invalid role'; END IF;
  IF p_role = 'owner' THEN p_shop_id := NULL; END IF;
  IF p_shop_id IS NULL AND p_role IN ('cashier', 'operator') THEN
    RAISE EXCEPTION 'Cashier/operator must be tied to a store';
  END IF;
  IF p_shop_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.shops WHERE id = p_shop_id AND org_id = p_org_id) THEN
    RAISE EXCEPTION 'Store is not in this business';
  END IF;
  SELECT id INTO v_user FROM public.users WHERE lower(email) = v_email;
  IF v_user IS NOT NULL THEN
    INSERT INTO public.memberships (user_id, org_id, shop_id, role) VALUES (v_user, p_org_id, p_shop_id, p_role)
    ON CONFLICT DO NOTHING;
    RETURN 'added';
  END IF;
  INSERT INTO public.invites (org_id, shop_id, email, role, invited_by)
  VALUES (p_org_id, p_shop_id, v_email, p_role, auth.uid()) ON CONFLICT DO NOTHING;
  RETURN 'invited';
END $$;

CREATE OR REPLACE FUNCTION public.remove_member(p_membership_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.memberships%ROWTYPE;
BEGIN
  SELECT * INTO m FROM public.memberships WHERE id = p_membership_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT public.is_org_owner(m.org_id) THEN RAISE EXCEPTION 'Only the owner can manage the team'; END IF;
  IF m.role = 'owner' AND (SELECT COUNT(*) FROM public.memberships WHERE org_id = m.org_id AND role = 'owner') <= 1 THEN
    RAISE EXCEPTION 'A business needs at least one owner';
  END IF;
  DELETE FROM public.memberships WHERE id = p_membership_id;
END $$;

CREATE OR REPLACE FUNCTION public.remove_invite(p_invite_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org UUID;
BEGIN
  SELECT org_id INTO v_org FROM public.invites WHERE id = p_invite_id;
  IF v_org IS NULL THEN RETURN; END IF;
  IF NOT public.is_org_owner(v_org) THEN RAISE EXCEPTION 'Only the owner can manage the team'; END IF;
  DELETE FROM public.invites WHERE id = p_invite_id;
END $$;

-- signup trigger now also redeems invites
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.users (id, email, name, role)
  VALUES (NEW.id, COALESCE(NEW.email, ''), COALESCE(NEW.raw_user_meta_data->>'name', ''), 'staff')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.memberships (user_id, org_id, shop_id, role)
  SELECT NEW.id, org_id, shop_id, role FROM public.invites WHERE lower(email) = lower(COALESCE(NEW.email, ''))
  ON CONFLICT DO NOTHING;
  DELETE FROM public.invites WHERE lower(email) = lower(COALESCE(NEW.email, ''));
  RETURN NEW;
END $$;

-- --------------------------------------------
-- 7. Orders RPCs, multi-store aware
-- --------------------------------------------
CREATE OR REPLACE FUNCTION public.create_order(
  p_shop_id UUID, p_phone TEXT, p_name TEXT, p_address TEXT, p_items JSONB, p_advance NUMERIC,
  p_method TEXT DEFAULT 'cash', p_delivery_date TIMESTAMPTZ DEFAULT NULL, p_created_at TIMESTAMPTZ DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org UUID; v_customer_id UUID; v_items JSONB := '[]'::jsonb; v_total NUMERIC(10, 2) := 0;
  v_order public.orders%ROWTYPE; v_elem JSONB; v_svc public.service_items%ROWTYPE; v_qty INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.shop_can(p_shop_id, 'sell') THEN RAISE EXCEPTION 'Not allowed to create orders in this store'; END IF;
  IF NOT public.shop_is_active(p_shop_id) AND NOT public.is_super_admin() THEN RAISE EXCEPTION 'Subscription expired'; END IF;
  IF p_phone !~ '^[0-9]{10}$' THEN RAISE EXCEPTION 'Phone must be 10 digits'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Order needs at least one item'; END IF;
  SELECT org_id INTO v_org FROM public.shops WHERE id = p_shop_id;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_elem->>'qty')::INTEGER;
    IF v_qty IS NULL OR v_qty <= 0 OR v_qty > 1000 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT * INTO v_svc FROM public.service_items WHERE id = (v_elem->>'service_id')::UUID AND shop_id = p_shop_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unknown service item'; END IF;
    v_total := v_total + v_svc.price * v_qty;
    v_items := v_items || jsonb_build_object('item_name', v_svc.item_name, 'service_type', v_svc.service_type,
      'qty', v_qty, 'price', v_svc.price, 'notes', NULLIF(v_elem->>'notes', ''));
  END LOOP;
  IF p_advance < 0 OR p_advance > v_total THEN RAISE EXCEPTION 'Advance must be between 0 and the total'; END IF;

  INSERT INTO public.customers (org_id, shop_id, phone, name, address)
  VALUES (v_org, p_shop_id, p_phone, COALESCE(p_name, ''), COALESCE(p_address, ''))
  ON CONFLICT (org_id, phone) DO UPDATE
    SET name = COALESCE(NULLIF(EXCLUDED.name, ''), public.customers.name),
        address = COALESCE(NULLIF(EXCLUDED.address, ''), public.customers.address)
  RETURNING id INTO v_customer_id;

  INSERT INTO public.orders (shop_id, customer_id, items, total_amount, advance_paid, delivery_date, created_at)
  VALUES (p_shop_id, v_customer_id, v_items, v_total, 0,
          COALESCE(p_delivery_date, now() + INTERVAL '48 hours'), COALESCE(p_created_at, now()))
  RETURNING * INTO v_order;

  IF p_advance > 0 THEN
    INSERT INTO public.payments (shop_id, order_id, amount, method, received_by)
    VALUES (p_shop_id, v_order.id, p_advance, COALESCE(p_method, 'cash'), auth.uid());
  END IF;
  RETURN jsonb_build_object('id', v_order.id, 'order_number', v_order.order_number, 'public_token', v_order.public_token);
END $$;

CREATE OR REPLACE FUNCTION public.record_payment(p_order_id UUID, p_amount NUMERIC, p_method TEXT DEFAULT 'cash')
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order public.orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF NOT public.shop_can(v_order.shop_id, 'sell') THEN RAISE EXCEPTION 'Not allowed to take payments in this store'; END IF;
  IF NOT public.shop_is_active(v_order.shop_id) AND NOT public.is_super_admin() THEN RAISE EXCEPTION 'Subscription expired'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  IF p_amount > v_order.balance_amount THEN RAISE EXCEPTION 'Amount exceeds balance due (%)', v_order.balance_amount; END IF;
  INSERT INTO public.payments (shop_id, order_id, amount, method, received_by)
  VALUES (v_order.shop_id, v_order.id, p_amount, COALESCE(p_method, 'cash'), auth.uid());
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  RETURN jsonb_build_object('advance_paid', v_order.advance_paid, 'balance_amount', v_order.balance_amount,
                            'payment_status', v_order.payment_status);
END $$;

-- --------------------------------------------
-- 8. Dashboard + reports (aggregated in SQL, scoped to stores the caller can see)
-- --------------------------------------------
CREATE OR REPLACE FUNCTION public.get_dashboard(p_shop_ids UUID[], p_day_start TIMESTAMPTZ)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE v_ids UUID[];
BEGIN
  SELECT COALESCE(array_agg(id), '{}') INTO v_ids FROM public.shops
   WHERE id = ANY(p_shop_ids) AND public.shop_can(id, 'view');
  RETURN jsonb_build_object(
    'orders_today', (SELECT COUNT(*) FROM public.orders WHERE shop_id = ANY(v_ids) AND created_at >= p_day_start),
    'ready', (SELECT COUNT(*) FROM public.orders WHERE shop_id = ANY(v_ids) AND order_status = 'Ready'),
    'in_progress', (SELECT COUNT(*) FROM public.orders WHERE shop_id = ANY(v_ids) AND order_status IN ('Received', 'Processing')),
    'overdue', (SELECT COUNT(*) FROM public.orders WHERE shop_id = ANY(v_ids) AND order_status <> 'Delivered' AND delivery_date < now()),
    'collected_today', (SELECT COALESCE(SUM(amount), 0) FROM public.payments WHERE shop_id = ANY(v_ids) AND created_at >= p_day_start),
    'dues_total', (SELECT COALESCE(SUM(balance_amount), 0) FROM public.orders WHERE shop_id = ANY(v_ids) AND balance_amount > 0)
  );
END $$;

CREATE OR REPLACE FUNCTION public.get_report(p_shop_ids UUID[], p_from TIMESTAMPTZ, p_to TIMESTAMPTZ, p_tz TEXT DEFAULT 'Asia/Kolkata')
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE v_ids UUID[];
BEGIN
  SELECT COALESCE(array_agg(id), '{}') INTO v_ids FROM public.shops
   WHERE id = ANY(p_shop_ids) AND public.shop_can(id, 'manage');
  RETURN jsonb_build_object(
    'collected', (SELECT COALESCE(SUM(amount), 0) FROM public.payments WHERE shop_id = ANY(v_ids) AND created_at >= p_from AND created_at < p_to),
    'orders_count', (SELECT COUNT(*) FROM public.orders WHERE shop_id = ANY(v_ids) AND created_at >= p_from AND created_at < p_to),
    'orders_value', (SELECT COALESCE(SUM(total_amount), 0) FROM public.orders WHERE shop_id = ANY(v_ids) AND created_at >= p_from AND created_at < p_to),
    'dues_total', (SELECT COALESCE(SUM(balance_amount), 0) FROM public.orders WHERE shop_id = ANY(v_ids) AND balance_amount > 0),
    'by_day', COALESCE((SELECT jsonb_agg(d ORDER BY d.day) FROM (
        SELECT (created_at AT TIME ZONE p_tz)::date AS day, SUM(amount) AS collected
        FROM public.payments WHERE shop_id = ANY(v_ids) AND created_at >= p_from AND created_at < p_to GROUP BY 1) d), '[]'::jsonb),
    'by_store', COALESCE((SELECT jsonb_agg(x) FROM (
        SELECT s.id AS shop_id, s.name,
          (SELECT COALESCE(SUM(amount), 0) FROM public.payments p WHERE p.shop_id = s.id AND p.created_at >= p_from AND p.created_at < p_to) AS collected,
          (SELECT COUNT(*) FROM public.orders o WHERE o.shop_id = s.id AND o.created_at >= p_from AND o.created_at < p_to) AS orders_count,
          (SELECT COALESCE(SUM(total_amount), 0) FROM public.orders o WHERE o.shop_id = s.id AND o.created_at >= p_from AND o.created_at < p_to) AS orders_value,
          (SELECT COALESCE(SUM(balance_amount), 0) FROM public.orders o WHERE o.shop_id = s.id AND o.balance_amount > 0) AS dues
        FROM public.shops s WHERE s.id = ANY(v_ids)) x), '[]'::jsonb),
    'by_service', COALESCE((SELECT jsonb_agg(y) FROM (
        SELECT i->>'service_type' AS service_type, SUM((i->>'qty')::int) AS qty,
               SUM((i->>'qty')::int * (i->>'price')::numeric) AS amount
        FROM public.orders o, jsonb_array_elements(o.items) i
        WHERE o.shop_id = ANY(v_ids) AND o.created_at >= p_from AND o.created_at < p_to GROUP BY 1 ORDER BY 3 DESC) y), '[]'::jsonb),
    'top_items', COALESCE((SELECT jsonb_agg(z) FROM (
        SELECT i->>'item_name' AS item_name, SUM((i->>'qty')::int) AS qty,
               SUM((i->>'qty')::int * (i->>'price')::numeric) AS amount
        FROM public.orders o, jsonb_array_elements(o.items) i
        WHERE o.shop_id = ANY(v_ids) AND o.created_at >= p_from AND o.created_at < p_to GROUP BY 1 ORDER BY 3 DESC LIMIT 8) z), '[]'::jsonb)
  );
END $$;

-- --------------------------------------------
-- 9. Platform admin
-- --------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_organization(
  p_org UUID, p_name TEXT, p_plan TEXT, p_status TEXT, p_valid_till DATE)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Platform admin only'; END IF;
  UPDATE public.organizations SET name = p_name, plan = p_plan, subscription_status = p_status, valid_till = p_valid_till
  WHERE id = p_org;
END $$;

CREATE OR REPLACE FUNCTION public.admin_create_organization(
  p_name TEXT, p_owner_email TEXT, p_store_name TEXT, p_phone TEXT, p_address TEXT, p_valid_till DATE)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org UUID; v_shop UUID; v_user UUID;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Platform admin only'; END IF;
  INSERT INTO public.organizations (name, valid_till) VALUES (trim(p_name), COALESCE(p_valid_till, CURRENT_DATE + 30)) RETURNING id INTO v_org;
  INSERT INTO public.shops (org_id, name, slug, phone, address, code)
  VALUES (v_org, COALESCE(NULLIF(trim(p_store_name), ''), trim(p_name)), public.make_slug(COALESCE(NULLIF(trim(p_store_name), ''), p_name)),
          COALESCE(p_phone, ''), COALESCE(p_address, ''), 'S1') RETURNING id INTO v_shop;
  PERFORM public.seed_default_services(v_shop);
  SELECT id INTO v_user FROM public.users WHERE lower(email) = lower(trim(p_owner_email));
  IF v_user IS NOT NULL THEN
    INSERT INTO public.memberships (user_id, org_id, shop_id, role) VALUES (v_user, v_org, NULL, 'owner');
    UPDATE public.organizations SET owner_id = v_user WHERE id = v_org;
  ELSE
    INSERT INTO public.invites (org_id, shop_id, email, role, invited_by)
    VALUES (v_org, NULL, lower(trim(p_owner_email)), 'owner', auth.uid());
  END IF;
  RETURN v_org;
END $$;

-- --------------------------------------------
-- 10. Function grants
-- --------------------------------------------
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'create_organization(text,text,text,text)',
    'create_store(uuid,text,text,text,uuid)',
    'add_member(uuid,text,uuid,text)',
    'remove_member(uuid)',
    'remove_invite(uuid)',
    'get_dashboard(uuid[],timestamptz)',
    'get_report(uuid[],timestamptz,timestamptz,text)',
    'admin_update_organization(uuid,text,text,text,date)',
    'admin_create_organization(text,text,text,text,text,date)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;
