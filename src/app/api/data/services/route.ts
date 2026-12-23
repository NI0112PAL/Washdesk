import { NextRequest, NextResponse } from "next/server";
import { ServiceItem } from "@/lib/mongodb/models";
import { assertStore, errorResponse, isId, pick, requireUser } from "@/lib/access";

const EDITABLE = ["item_name", "service_type", "price", "icon_name"] as const;

async function serviceShop(id: unknown): Promise<string | null> {
  if (!isId(id)) return null;
  const svc = await ServiceItem.findById(id).select("shop_id").lean();
  return svc ? String(svc.shop_id) : null;
}

export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const shopId = request.nextUrl.searchParams.get("shopId");
    await assertStore(a, shopId);
    const services = await ServiceItem.find({ shop_id: shopId }).sort({ service_type: 1, item_name: 1 }).lean();
    const mapped = services.map((s) => ({
      id: String(s._id),
      shop_id: String(s.shop_id),
      item_name: s.item_name,
      service_type: s.service_type,
      price: s.price,
      icon_name: s.icon_name,
      created_at: s.created_at instanceof Date ? s.created_at.toISOString() : s.created_at,
    }));
    return NextResponse.json({ services: mapped });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { shopId, item_name, service_type, price, icon_name } = await request.json();
    await assertStore(a, shopId, "services.manage");
    if (!item_name || !service_type || !(Number(price) >= 0)) return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    await ServiceItem.create({ shop_id: shopId, item_name, service_type, price: Number(price), icon_name: icon_name || "shirt" });
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const a = await requireUser();
    const { id, ...patch } = await request.json();
    const shopId = await serviceShop(id);
    if (!shopId) return NextResponse.json({ error: "Service not found" }, { status: 404 });
    await assertStore(a, shopId, "services.manage");
    await ServiceItem.findByIdAndUpdate(id, pick(patch, EDITABLE));
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const a = await requireUser();
    const id = request.nextUrl.searchParams.get("id");
    const shopId = await serviceShop(id);
    if (!shopId) return NextResponse.json({ error: "Service not found" }, { status: 404 });
    await assertStore(a, shopId, "services.manage");
    await ServiceItem.findByIdAndDelete(id);
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
