-- Public "order by WhatsApp" page: anonymous visitors may read ONE store's
-- public details + rate list by slug, through this function only (no table access for anon).
-- Never exposes UPI, WhatsApp keys, customers or orders.

CREATE OR REPLACE FUNCTION public.get_public_store(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = public
AS $$
DECLARE
  v_shop public.shops%ROWTYPE;
BEGIN
  SELECT * INTO v_shop FROM public.shops WHERE slug = p_slug;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'shop', jsonb_build_object(
      'name', v_shop.name,
      'slug', v_shop.slug,
      'logo_url', v_shop.logo_url,
      'address', v_shop.address,
      'phone', v_shop.phone
    ),
    'services', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'item_name', s.item_name,
          'service_type', s.service_type,
          'price', s.price,
          'icon_name', s.icon_name
        ) ORDER BY s.service_type, s.item_name
      )
      FROM public.service_items s
      WHERE s.shop_id = v_shop.id
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_store(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_store(TEXT) TO anon, authenticated;
