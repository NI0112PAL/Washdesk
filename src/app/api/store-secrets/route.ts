import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createServiceClient } from "@/lib/supabase/server";

/**
 * Save or clear a store's WhatsApp API key (write-only; the browser can never read it back).
 * Body: { storeId: string, apiKey: string | null }
 */
export async function POST(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const storeId = typeof body.storeId === "string" ? body.storeId : "";
  const apiKey = typeof body.apiKey === "string" && body.apiKey.trim() ? body.apiKey.trim() : null;
  if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 });

  // Only owners/managers of this store (checked by the database, as this user)
  const { data: allowed } = await supabase.rpc("shop_can", { p_shop: storeId, p_perm: "manage" });
  if (allowed !== true) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const service = createServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Server is missing SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  }

  if (apiKey) {
    const { error } = await service
      .from("store_secrets")
      .upsert({ shop_id: storeId, whatsapp_api_key: apiKey, updated_at: new Date().toISOString() });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    await service.from("store_secrets").delete().eq("shop_id", storeId);
  }
  await service.from("shops").update({ whatsapp_enabled: Boolean(apiKey) }).eq("id", storeId);

  return NextResponse.json({ success: true, enabled: Boolean(apiKey) });
}
