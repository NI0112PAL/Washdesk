-- ============================================
-- WashDesk 002: Security & foundation
-- Run AFTER 001_initial.sql
-- ============================================

-- --------------------------------------------
-- 1. Close the public-read holes
-- --------------------------------------------
DROP POLICY IF EXISTS "Public can read orders for tracking" ON public.orders;
DROP POLICY IF EXISTS "Public can read shops for tracking" ON public.shops;
DROP POLICY IF EXISTS "Public can read customers for tracking" ON public.customers;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- --------------------------------------------
-- 2. Unguessable tracking token
-- --------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS public_token TEXT NOT NULL
  DEFAULT replace(gen_random_uuid()::text, '-', '');
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_public_token ON public.orders(public_token);

CREATE OR REPLACE FUNCTION public.get_tracking_order(p_slug TEXT, p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = public
AS $$
DECLARE
  v_shop public.shops%ROWTYPE;
  v_order JSONB;
BEGIN
  SELECT * INTO v_shop FROM public.shops WHERE slug = p_slug;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'order_number', o.order_number,
    'items', o.items,
    'total_amount', o.total_amount,
    'advance_paid', o.advance_paid,
    'balance_amount', o.balance_amount,
    'payment_status', o.payment_status,
    'order_status', o.order_status,
    'delivery_date', o.delivery_date,
    'created_at', o.created_at,
    'customer_name', split_part(c.name, ' ', 1)
  )
  INTO v_order
  FROM public.orders o
  JOIN public.customers c ON c.id = o.customer_id
  WHERE o.shop_id = v_shop.id AND o.public_token = p_token;

  RETURN jsonb_build_object(
    'shop', jsonb_build_object(
      'name', v_shop.name,
      'slug', v_shop.slug,
      'logo_url', v_shop.logo_url,
      'address', v_shop.address,
      'upi_id', v_shop.upi_id
    ),
    'order', v_order
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_tracking_order(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_tracking_order(TEXT, TEXT) TO anon, authenticated;

-- --------------------------------------------
-- 3. Users: stop role/shop self-escalation + auto profile on signup
-- --------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_user_update()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- auth.uid() is NULL for service role / SQL editor: allowed
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    IF NEW.id <> OLD.id
       OR NEW.role <> OLD.role
       OR NEW.shop_id IS DISTINCT FROM OLD.shop_id
       OR NEW.email <> OLD.email THEN
      RAISE EXCEPTION 'You cannot change role, shop or email';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_guard_user_update ON public.users;
CREATE TRIGGER trigger_guard_user_update
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_update();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'name', ''),
    'staff'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for users who signed up earlier
INSERT INTO public.users (id, email, name, role)
SELECT id, COALESCE(email, ''), '', 'staff' FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------
-- 4. WhatsApp key leaves the readable shops table
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_secrets (
  shop_id UUID PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  whatsapp_api_key TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- RLS on, NO policies: only the service role (server) can read/write.
ALTER TABLE public.store_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_secrets FROM anon, authenticated;

ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS whatsapp_enabled BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'shops' AND column_name = 'whatsapp_api_key'
  ) THEN
    INSERT INTO public.store_secrets (shop_id, whatsapp_api_key)
    SELECT id, whatsapp_api_key FROM public.shops WHERE whatsapp_api_key IS NOT NULL
    ON CONFLICT (shop_id) DO NOTHING;
    UPDATE public.shops SET whatsapp_enabled = true WHERE whatsapp_api_key IS NOT NULL;
    ALTER TABLE public.shops DROP COLUMN whatsapp_api_key;
  END IF;
END $$;

-- --------------------------------------------
-- 5. Race-free order numbers
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_counters (
  shop_id UUID PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  last_number INTEGER NOT NULL
);
ALTER TABLE public.store_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_counters FROM anon, authenticated;

INSERT INTO public.store_counters (shop_id, last_number)
SELECT shop_id, MAX(order_number) FROM public.orders GROUP BY shop_id
ON CONFLICT (shop_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_next_order_number(p_shop_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_num INTEGER;
BEGIN
  INSERT INTO public.store_counters (shop_id, last_number)
  VALUES (p_shop_id, 1001)
  ON CONFLICT (shop_id) DO UPDATE SET last_number = store_counters.last_number + 1
  RETURNING last_number INTO next_num;
  RETURN next_num;
END;
$$;
REVOKE ALL ON FUNCTION public.get_next_order_number(UUID) FROM PUBLIC, anon, authenticated;

-- --------------------------------------------
-- 6. Payments ledger
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash', 'upi', 'card')),
  received_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_shop_created ON public.payments(shop_id, created_at);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admins manage all payments" ON public.payments
  FOR ALL USING (public.is_super_admin());
CREATE POLICY "Shop members read own payments" ON public.payments
  FOR SELECT USING (shop_id = public.get_user_shop_id());

-- Orders.advance_paid is always the sum of payments
CREATE OR REPLACE FUNCTION public.sync_order_payments()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.orders
  SET advance_paid = (SELECT COALESCE(SUM(amount), 0) FROM public.payments WHERE order_id = NEW.order_id)
  WHERE id = NEW.order_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_sync_order_payments ON public.payments;
CREATE TRIGGER trigger_sync_order_payments
  AFTER INSERT ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.sync_order_payments();

-- Backfill: existing advances become one payment each
INSERT INTO public.payments (shop_id, order_id, amount, method, created_at)
SELECT shop_id, id, LEAST(advance_paid, total_amount), 'cash', created_at
FROM public.orders
WHERE advance_paid > 0 AND total_amount > 0
  AND NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.order_id = orders.id);

-- --------------------------------------------
-- 7. Status history + legal transitions
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON public.order_events(order_id);
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admins read all order events" ON public.order_events
  FOR SELECT USING (public.is_super_admin());
CREATE POLICY "Shop members read own order events" ON public.order_events
  FOR SELECT USING (shop_id = public.get_user_shop_id());

CREATE OR REPLACE FUNCTION public.check_order_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.order_status IS DISTINCT FROM OLD.order_status AND auth.uid() IS NOT NULL THEN
    IF NOT (
      (OLD.order_status = 'Received'   AND NEW.order_status = 'Processing') OR
      (OLD.order_status = 'Processing' AND NEW.order_status = 'Ready') OR
      (OLD.order_status = 'Ready'      AND NEW.order_status = 'Delivered')
    ) THEN
      RAISE EXCEPTION 'Illegal status change % -> %', OLD.order_status, NEW.order_status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_check_order_transition ON public.orders;
CREATE TRIGGER trigger_check_order_transition
  BEFORE UPDATE OF order_status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.check_order_transition();

CREATE OR REPLACE FUNCTION public.log_order_event()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.order_events (shop_id, order_id, from_status, to_status, changed_by)
    VALUES (NEW.shop_id, NEW.id, NULL, NEW.order_status, auth.uid());
  ELSIF NEW.order_status IS DISTINCT FROM OLD.order_status THEN
    INSERT INTO public.order_events (shop_id, order_id, from_status, to_status, changed_by)
    VALUES (NEW.shop_id, NEW.id, OLD.order_status, NEW.order_status, auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_log_order_event ON public.orders;
CREATE TRIGGER trigger_log_order_event
  AFTER INSERT OR UPDATE OF order_status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_event();

-- --------------------------------------------
-- 8. Subscription enforcement (writes only; reads stay so a lock screen can show)
-- --------------------------------------------
CREATE OR REPLACE FUNCTION public.shop_is_active(p_shop_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT subscription_status = 'active' AND valid_till >= CURRENT_DATE
     FROM public.shops WHERE id = p_shop_id),
    false
  );
$$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['orders', 'customers', 'service_items'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Active subscription required (insert)" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "Active subscription required (update)" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "Active subscription required (insert)" ON public.%I AS RESTRICTIVE FOR INSERT
         WITH CHECK (public.is_super_admin() OR public.shop_is_active(shop_id))', t);
    EXECUTE format(
      'CREATE POLICY "Active subscription required (update)" ON public.%I AS RESTRICTIVE FOR UPDATE
         USING (public.is_super_admin() OR public.shop_is_active(shop_id))
         WITH CHECK (public.is_super_admin() OR public.shop_is_active(shop_id))', t);
  END LOOP;
END $$;

-- --------------------------------------------
-- 9. Orders are written only through RPCs (money fields are server-controlled)
-- --------------------------------------------
REVOKE INSERT, UPDATE, DELETE ON public.orders FROM authenticated;
GRANT UPDATE (order_status, delivery_date) ON public.orders TO authenticated;

-- create_order: customer upsert + order + first payment in ONE transaction.
-- p_items: [{"service_id": uuid, "qty": int, "notes": text?}] — prices come from service_items.
CREATE OR REPLACE FUNCTION public.create_order(
  p_shop_id UUID,
  p_phone TEXT,
  p_name TEXT,
  p_address TEXT,
  p_items JSONB,
  p_advance NUMERIC,
  p_method TEXT DEFAULT 'cash',
  p_delivery_date TIMESTAMPTZ DEFAULT NULL,
  p_created_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_id UUID;
  v_items JSONB := '[]'::jsonb;
  v_total NUMERIC(10, 2) := 0;
  v_order public.orders%ROWTYPE;
  v_elem JSONB;
  v_svc public.service_items%ROWTYPE;
  v_qty INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT (public.is_super_admin() OR public.get_user_shop_id() = p_shop_id) THEN
    RAISE EXCEPTION 'Not allowed for this shop';
  END IF;
  IF NOT public.shop_is_active(p_shop_id) AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Subscription expired';
  END IF;
  IF p_phone !~ '^[0-9]{10}$' THEN
    RAISE EXCEPTION 'Phone must be 10 digits';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order needs at least one item';
  END IF;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_elem->>'qty')::INTEGER;
    IF v_qty IS NULL OR v_qty <= 0 OR v_qty > 1000 THEN
      RAISE EXCEPTION 'Invalid quantity';
    END IF;
    SELECT * INTO v_svc FROM public.service_items
      WHERE id = (v_elem->>'service_id')::UUID AND shop_id = p_shop_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Unknown service item';
    END IF;
    v_total := v_total + v_svc.price * v_qty;
    v_items := v_items || jsonb_build_object(
      'item_name', v_svc.item_name,
      'service_type', v_svc.service_type,
      'qty', v_qty,
      'price', v_svc.price,
      'notes', NULLIF(v_elem->>'notes', '')
    );
  END LOOP;

  IF p_advance < 0 OR p_advance > v_total THEN
    RAISE EXCEPTION 'Advance must be between 0 and the total';
  END IF;

  INSERT INTO public.customers (shop_id, phone, name, address)
  VALUES (p_shop_id, p_phone, COALESCE(p_name, ''), COALESCE(p_address, ''))
  ON CONFLICT (shop_id, phone) DO UPDATE
    SET name = COALESCE(NULLIF(EXCLUDED.name, ''), public.customers.name),
        address = COALESCE(NULLIF(EXCLUDED.address, ''), public.customers.address)
  RETURNING id INTO v_customer_id;

  INSERT INTO public.orders (shop_id, customer_id, items, total_amount, advance_paid, delivery_date, created_at)
  VALUES (
    p_shop_id, v_customer_id, v_items, v_total, 0,
    COALESCE(p_delivery_date, now() + INTERVAL '48 hours'),
    COALESCE(p_created_at, now())
  )
  RETURNING * INTO v_order;

  IF p_advance > 0 THEN
    INSERT INTO public.payments (shop_id, order_id, amount, method, received_by)
    VALUES (p_shop_id, v_order.id, p_advance, COALESCE(p_method, 'cash'), auth.uid());
  END IF;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'public_token', v_order.public_token
  );
END;
$$;
REVOKE ALL ON FUNCTION public.create_order(UUID, TEXT, TEXT, TEXT, JSONB, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order(UUID, TEXT, TEXT, TEXT, JSONB, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

-- record_payment: adds a ledger row; trigger updates the order.
CREATE OR REPLACE FUNCTION public.record_payment(
  p_order_id UUID,
  p_amount NUMERIC,
  p_method TEXT DEFAULT 'cash'
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- lock the row so two simultaneous payments cannot overpay
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF NOT (public.is_super_admin() OR public.get_user_shop_id() = v_order.shop_id) THEN
    RAISE EXCEPTION 'Not allowed for this shop';
  END IF;
  IF NOT public.shop_is_active(v_order.shop_id) AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Subscription expired';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;
  IF p_amount > v_order.balance_amount THEN
    RAISE EXCEPTION 'Amount exceeds balance due (%)', v_order.balance_amount;
  END IF;

  INSERT INTO public.payments (shop_id, order_id, amount, method, received_by)
  VALUES (v_order.shop_id, v_order.id, p_amount, COALESCE(p_method, 'cash'), auth.uid());

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  RETURN jsonb_build_object(
    'advance_paid', v_order.advance_paid,
    'balance_amount', v_order.balance_amount,
    'payment_status', v_order.payment_status
  );
END;
$$;
REVOKE ALL ON FUNCTION public.record_payment(UUID, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(UUID, NUMERIC, TEXT) TO authenticated;
