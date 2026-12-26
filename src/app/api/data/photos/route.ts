import { NextRequest, NextResponse } from "next/server";
import { assertStore, errorResponse, isId, requireUser } from "@/lib/access";
import { Order, OrderPhoto } from "@/lib/mongodb/models";
import { MAX_STAGE_PHOTOS, readJpeg } from "@/lib/photos";

/** Keeps the "returned" photo count that order lists use for the delivery reminder. */
async function syncDropCount(orderId: unknown) {
  await Order.updateOne({ _id: orderId }, { drop_photos: await OrderPhoto.countDocuments({ order_id: orderId, stage: "drop" }) });
}

/** Staff add a photo of the clothes when taking ("pickup") or returning ("drop") them. */
export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { orderId, stage, photo } = await request.json();
    if (!isId(orderId) || !["pickup", "drop"].includes(stage)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const order = await Order.findById(orderId).select("shop_id").lean();
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    await assertStore(a, String(order.shop_id), "orders.updateStatus");

    let data: Buffer;
    try {
      data = readJpeg(photo);
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
    if ((await OrderPhoto.countDocuments({ order_id: orderId, stage })) >= MAX_STAGE_PHOTOS) {
      return NextResponse.json({ error: `Only ${MAX_STAGE_PHOTOS} photos can be added here.` }, { status: 400 });
    }
    const doc = await OrderPhoto.create({ shop_id: order.shop_id, order_id: orderId, stage, data, created_by: a.user.id });
    if (stage === "drop") await syncDropCount(orderId);
    return NextResponse.json({ id: String(doc._id) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Remove a wrong photo. Needs a cashier or above; the customer's own photos stay. */
export async function DELETE(request: NextRequest) {
  try {
    const a = await requireUser();
    const id = request.nextUrl.searchParams.get("id");
    const photo = isId(id) ? await OrderPhoto.findById(id).select("shop_id order_id stage").lean() : null;
    if (!photo || photo.stage === "customer") return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    await assertStore(a, String(photo.shop_id), "orders.create");
    await OrderPhoto.deleteOne({ _id: photo._id });
    if (photo.stage === "drop") await syncDropCount(photo.order_id);
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
