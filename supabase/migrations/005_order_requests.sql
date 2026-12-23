-- Customer order requests: what a customer submits on the public /order/<slug> page.
-- Anonymous visitors can ONLY call create_order_request() (validated + throttled).
-- Staff read their stores' requests via RLS and change status via set_request_status().

CREATE TABLE IF NOT EXISTS public.order_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  pickup BOOLEAN NOT NULL DEFAULT true,
  note TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL,
  est_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'converted', 'dismissed')),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_requests_shop_status ON public.order_requests (shop_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_requests_phone ON public.order_requests (shop_id, phone, created_at DESC);

ALTER TABLE public.order_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members read order requests" ON public.order_requests;
CREATE POLICY "Members read order requests" ON public.order_requests
  FOR SELECT USING (shop_id IN (SELECT public.my_shop_ids()) OR public.is_super_admin());
-- No INSERT/UPDATE/DELETE policies on purpose: writes go through the functions below.

-- Public: submit a request. Prices and names always come from the rate list, never from the caller.
CREATE OR REPLACE FUNCTION public.create_order_request(
  p_slug TEXT, p_name TEXT, p_phone TEXT, p_address TEXT, p_pickup BOOLEAN, p_note TEXT, p_items JSONB)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop public.shops%ROWTYPE;
  v_items JSONB := '[]'::jsonb;
  v_total NUMERIC(10, 2) := 0;
  v_elem JSONB;
  v_svc public.service_items%ROWTYPE;
  v_qty INTEGER;
  v_id UUID;
BEGIN
  SELECT * INTO v_shop FROM public.shops WHERE slug = p_slug;
  IF NOT FOUND THEN RAISE EXCEPTION 'Shop not found'; END IF;
  IF NOT public.shop_is_active(v_shop.id) THEN RAISE EXCEPTION 'This shop is not taking orders right now'; END IF;

  p_name := btrim(COALESCE(p_name, ''));
  p_address := btrim(COALESCE(p_address, ''));
  p_note := btrim(COALESCE(p_note, ''));
  IF char_length(p_name) < 2 OR char_length(p_name) > 80 THEN RAISE EXCEPTION 'Please enter your name'; END IF;
  IF COALESCE(p_phone, '') !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'Enter a valid 10-digit mobile number'; END IF;
  IF char_length(p_address) > 300 OR char_length(p_note) > 300 THEN RAISE EXCEPTION 'Address or note is too long'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 40 THEN
    RAISE EXCEPTION 'Add at least one item';
  END IF;

  -- Throttle: 5 per phone per hour, 120 per shop per hour
  IF (SELECT count(*) FROM public.order_requests WHERE shop_id = v_shop.id AND phone = p_phone AND created_at > now() - interval '1 hour') >= 5
     OR (SELECT count(*) FROM public.order_requests WHERE shop_id = v_shop.id AND created_at > now() - interval '1 hour') >= 120 THEN
    RAISE EXCEPTION 'Too many requests. Please call the shop.';
  END IF;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := COALESCE((v_elem->>'qty')::INTEGER, 0);
    IF v_qty < 1 OR v_qty > 99 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT * INTO v_svc FROM public.service_items WHERE id = (v_elem->>'service_id')::UUID AND shop_id = v_shop.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unknown item'; END IF;
    v_total := v_total + v_svc.price * v_qty;
    v_items := v_items || jsonb_build_object(
      'service_id', v_svc.id, 'item_name', v_svc.item_name, 'service_type', v_svc.service_type,
      'qty', v_qty, 'price', v_svc.price);
  END LOOP;

  INSERT INTO public.order_requests (shop_id, name, phone, address, pickup, note, items, est_total)
  VALUES (v_shop.id, p_name, p_phone, p_address, COALESCE(p_pickup, true), p_note, v_items, v_total)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('id', v_id);
END;
$$;
REVOKE ALL ON FUNCTION public.create_order_request(TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_order_request(TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, JSONB) TO anon, authenticated;

-- Staff: mark a request converted (after making the real order) or dismissed.
CREATE OR REPLACE FUNCTION public.set_request_status(p_id UUID, p_status TEXT, p_order_id UUID DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_shop UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_status NOT IN ('new', 'converted', 'dismissed') THEN RAISE EXCEPTION 'Invalid status'; END IF;
  SELECT shop_id INTO v_shop FROM public.order_requests WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF NOT public.shop_can(v_shop, 'sell') THEN RAISE EXCEPTION 'Not allowed in this store'; END IF;
  UPDATE public.order_requests SET status = p_status, order_id = p_order_id WHERE id = p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_request_status(UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_request_status(UUID, TEXT, UUID) TO authenticated;
