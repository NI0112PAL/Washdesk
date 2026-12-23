import { NextRequest, NextResponse } from "next/server";
import { assertStore, errorResponse, requireUser } from "@/lib/access";
import { Store } from "@/lib/mongodb/models";

export async function POST(request: NextRequest) {
  try {
    return await save(request);
  } catch (e) {
    return errorResponse(e);
  }
}

async function save(request: NextRequest) {
  const a = await requireUser();

  const body = await request.json().catch(() => ({}));
  const storeId = typeof body.storeId === "string" ? body.storeId : "";
  const apiKey = typeof body.apiKey === "string" && body.apiKey.trim() ? body.apiKey.trim() : null;
  if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 });

  await assertStore(a, storeId, "store.settings");
  await Store.findByIdAndUpdate(storeId, {
    whatsapp_api_key: apiKey,
    whatsapp_enabled: Boolean(apiKey),
  });

  return NextResponse.json({ success: true, enabled: Boolean(apiKey) });
}
