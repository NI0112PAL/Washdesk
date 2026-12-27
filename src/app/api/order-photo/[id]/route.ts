import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connection";
import { Order, OrderPhoto } from "@/lib/mongodb/models";
import { AccessError, assertStore, errorResponse, isId, requireUser } from "@/lib/access";

/** The picture itself: for the shop's signed-in staff, or for the customer with the secret token of their order link. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!isId(id)) throw new AccessError(404, "Not found");
    const token = request.nextUrl.searchParams.get("token");
    const access = token ? null : await requireUser();
    await connectDB();
    // Not lean: a lean document would hold the driver's Binary object instead of a Buffer.
    const photo = await OrderPhoto.findById(id);
    if (!photo) throw new AccessError(404, "Not found");
    if (access) await assertStore(access, String(photo.shop_id), "orders.view");
    else if (!photo.order_id || !(await Order.exists({ _id: photo.order_id, public_token: token }))) throw new AccessError(404, "Not found");
    return new NextResponse(new Uint8Array(photo.data), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
