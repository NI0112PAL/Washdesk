import { NextRequest, NextResponse } from "next/server";
import { assertStore, errorResponse, isId, requireUser } from "@/lib/access";
import { getDemoPhoto } from "@/lib/data/demo-requests";
import { connectDB } from "@/lib/mongodb/connection";
import { Order, OrderPhoto, OrderRequest } from "@/lib/mongodb/models";

/** One item photo. Staff of the shop see it with their login, the customer with the tracking token of that order (?t=). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });
    let data: Buffer | null = null;

    if (id.startsWith("demo-")) {
      data = getDemoPhoto(id);
    } else if (isId(id)) {
      const token = request.nextUrl.searchParams.get("t");
      await connectDB();
      const photo = await OrderPhoto.findById(id);
      if (!photo) return token ? notFound() : (await requireUser(), notFound());
      if (token) {
        const [o, r] = await Promise.all([
          photo.order_id ? Order.exists({ _id: photo.order_id, public_token: token }) : null,
          photo.request_id ? OrderRequest.exists({ _id: photo.request_id, public_token: token }) : null,
        ]);
        if (!o && !r) return notFound();
      } else {
        await assertStore(await requireUser(), String(photo.shop_id), "orders.view");
      }
      data = photo.data;
    }
    if (!data) return notFound();
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=86400" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
