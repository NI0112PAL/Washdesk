import { NextRequest, NextResponse } from "next/server";
import { Store, ServiceItem } from "@/lib/mongodb/models";
import { assertOrg, assertStore, errorResponse, pick, requireUser } from "@/lib/access";
import crypto from "crypto";
import { deliverySettings, isLatLng } from "@/lib/delivery";

const EDITABLE = ["name", "phone", "address", "upi_id", "logo_url", "whatsapp_provider"] as const;

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + crypto.randomBytes(3).toString("hex");
}

export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const orgId = assertOrg(a, request.nextUrl.searchParams.get("orgId"));
    const stores = await Store.find({ org_id: orgId }).sort({ created_at: 1 }).lean();
    const mapped = stores.map((s) => ({
      id: String(s._id),
      _id: String(s._id),
      org_id: String(s.org_id),
      code: s.code,
      name: s.name,
      slug: s.slug,
      logo_url: s.logo_url,
      phone: s.phone,
      address: s.address,
      upi_id: s.upi_id,
      whatsapp_enabled: s.whatsapp_enabled,
      whatsapp_provider: s.whatsapp_provider,
      lat: s.lat ?? null,
      lng: s.lng ?? null,
      delivery: deliverySettings(s.delivery),
      created_at: s.created_at instanceof Date ? s.created_at.toISOString() : s.created_at,
    }));
    return NextResponse.json({ stores: mapped });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { orgId, name, phone, address, copyFrom } = await request.json();
    if (typeof name !== "string" || !name.trim()) return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    assertOrg(a, orgId, "stores.manage");
    if (copyFrom && (await assertStore(a, copyFrom)) !== orgId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const count = await Store.countDocuments({ org_id: orgId });
    const store = await Store.create({
      org_id: orgId,
      name: name.trim(),
      phone: phone || "",
      address: address || "",
      slug: slugify(name),
      code: `S${count + 1}`,
    });
    if (copyFrom) {
      const services = await ServiceItem.find({ shop_id: copyFrom }).lean();
      if (services.length > 0) {
        await ServiceItem.insertMany(
          services.map((s) => ({ shop_id: store._id, item_name: s.item_name, service_type: s.service_type, price: s.price, icon_name: s.icon_name }))
        );
      }
    }
    return NextResponse.json({ id: String(store._id) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const a = await requireUser();
    const { id, ...patch } = await request.json();
    await assertStore(a, id, "store.settings");
    const update: Record<string, unknown> = pick(patch, EDITABLE);
    // Shop location: both or neither.
    if ("lat" in patch || "lng" in patch) {
      const loc = { lat: patch.lat, lng: patch.lng };
      if (patch.lat === null && patch.lng === null) Object.assign(update, { lat: null, lng: null });
      else if (isLatLng(loc)) Object.assign(update, loc);
      else return NextResponse.json({ error: "Invalid shop location" }, { status: 400 });
    }
    if ("delivery" in patch) update.delivery = deliverySettings(patch.delivery);
    await Store.findByIdAndUpdate(id, update);
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
