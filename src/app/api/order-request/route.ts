import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/demo-data";
import { addDemoRequest, listDemoRequests, setDemoRequestStatus, validateRequest } from "@/lib/data/demo-requests";
import type { RequestStatus } from "@/lib/types/database";

/**
 * POST  — public: a customer submits an order request from /order/<slug>.
 *         Real mode: calls the validated + throttled create_order_request() SQL function.
 * GET / PATCH — demo mode only: the demo owner's browser reads/updates the in-memory demo inbox.
 */

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const slug = typeof body.slug === "string" ? body.slug : "";
    const input = validateRequest(body);

    if (!isSupabaseConfigured()) {
      if (slug !== "demo") return NextResponse.json({ error: "Shop not found" }, { status: 404 });
      const req = addDemoRequest(input);
      return NextResponse.json({ ok: true, id: req.id });
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("create_order_request", {
      p_slug: slug,
      p_name: input.name,
      p_phone: input.phone,
      p_address: input.address,
      p_pickup: input.pickup,
      p_note: input.note,
      p_items: input.items,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, id: (data as { id: string }).id });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Bad request" }, { status: 400 });
  }
}

export async function GET() {
  if (isSupabaseConfigured()) return NextResponse.json({ error: "Not available" }, { status: 404 });
  return NextResponse.json({ requests: listDemoRequests() });
}

export async function PATCH(request: NextRequest) {
  if (isSupabaseConfigured()) return NextResponse.json({ error: "Not available" }, { status: 404 });
  try {
    const { id, status, orderId } = await request.json();
    if (!["new", "converted", "dismissed"].includes(status)) throw new Error("Invalid status");
    setDemoRequestStatus(String(id), status as RequestStatus, typeof orderId === "string" ? orderId : undefined);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Bad request" }, { status: 400 });
  }
}
