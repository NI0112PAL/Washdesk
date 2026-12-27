import { NextRequest, NextResponse } from "next/server";
import { Order, OrderPhoto, OrderRequest } from "@/lib/mongodb/models";
import { assertStore, assertStores, errorResponse, isId, requireUser } from "@/lib/access";
import { decodePhoto, PHOTO_STAGES } from "@/lib/photos";

type Owner = "order" | "request";
const FIELD = { order: "order_id", request: "request_id" } as const;
const isOwner = (v: unknown): v is Owner => v === "order" || v === "request";

const out = (p: { _id: unknown; stage: string; created_at: Date }, refId: string) => ({
  id: String(p._id),
  ref_id: refId,
  stage: p.stage,
  // The time makes a retaken photo a new address, so no browser shows the old one.
  url: `/api/order-photo/${p._id}?v=${p.created_at.getTime()}`,
  created_at: p.created_at.toISOString(),
});

/** Bag photos of orders or customer requests: ?owner=order|request&ids=a,b,c (without the picture data). */
export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const owner = request.nextUrl.searchParams.get("owner");
    const ids = (request.nextUrl.searchParams.get("ids") || "").split(",").filter(Boolean);
    if (!isOwner(owner) || ids.length > 200 || !ids.every(isId)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const field = FIELD[owner];
    const photos = await OrderPhoto.find({ [field]: { $in: ids } }).select("-data").sort({ created_at: 1 }).lean();
    if (photos.length) await assertStores(a, photos.map((p) => String(p.shop_id)), "orders.view");
    return NextResponse.json({ photos: photos.map((p) => out(p, String(p[field]))) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { owner, id, stage, image } = await request.json();
    if (!isOwner(owner) || !isId(id) || !PHOTO_STAGES.includes(stage)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const data = decodePhoto(image);
    if (!data) return NextResponse.json({ error: "This photo could not be used. Please take it again." }, { status: 400 });

    const doc = owner === "order"
      ? await Order.findById(id).select("shop_id order_status").lean()
      : await OrderRequest.findById(id).select("shop_id").lean();
    if (!doc) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    await assertStore(a, String(doc.shop_id), "orders.updateStatus");

    const key = { [FIELD[owner]]: id, stage };
    // Once the bag is handed over, the photos are the proof: one may still be added, never swapped.
    if (owner === "order" && doc.order_status === "Delivered" && (await OrderPhoto.exists(key))) {
      return NextResponse.json({ error: "The order is delivered, so its photo can't be changed." }, { status: 409 });
    }
    const photo = await OrderPhoto.findOneAndUpdate(
      key,
      { shop_id: doc.shop_id, data, taken_by: a.user.id, created_at: new Date() },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).select("-data").lean();
    return NextResponse.json({ photo: out(photo!, id) });
  } catch (e) {
    return errorResponse(e);
  }
}
