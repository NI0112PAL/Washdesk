import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DEMO_PUBLIC_SERVICES, DEMO_TRACKING_STORE, isSupabaseConfigured } from "@/lib/demo-data";
import type { PublicStorePayload } from "@/lib/types/database";

/** Public (anonymous) view of one store: name, contact and rate list. Goes through a SECURITY DEFINER function only. */
export async function loadPublicStore(slug: string): Promise<PublicStorePayload | null> {
  if (!isSupabaseConfigured()) {
    if (slug !== "demo") return null;
    const { name, slug: s, logo_url, address, phone } = DEMO_TRACKING_STORE;
    return { shop: { name, slug: s, logo_url, address, phone }, services: DEMO_PUBLIC_SERVICES };
  }
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.rpc("get_public_store", { p_slug: slug });
  return (data as PublicStorePayload | null) ?? null;
}
