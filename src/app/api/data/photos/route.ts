import { NextRequest, NextResponse } from "next/server";
import { Order, OrderPhoto, OrderRequest } from "@/lib/mongodb/models";
import { assertStores, errorResponse, oids, requireUser } from "@/lib/access";
import { groupPhotos, type PhotoEntry } from "@/lib/photo-groups";
import { photoOut } from "@/lib/photos";
import type { OrderPhoto as Photo } from "@/lib/types/database";

/** Every bag photo of the given stores, customer by customer: ?storeIds=a,b&search=&offset=&limit= */
export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const sp = request.nextUrl.searchParams;
    const storeIds = (sp.get("storeIds") || "").split(",").filter(Boolean);
    if (!storeIds.length) return NextResponse.json({ rows: [], total: 0 });
    await assertStores(a, storeIds, "orders.view");
    const search = (sp.get("search") || "").slice(0, 60);
    const limit = Math.min(Math.max(Number(sp.get("limit")) || 10, 1), 50);
    const offset = Math.max(Number(sp.get("offset")) || 0, 0);

    // Answered from the index alone (see OrderPhotoSchema), so the pictures themselves are never read here.
    const docs = await OrderPhoto.find({ shop_id: { $in: oids(storeIds) } }).select("_id shop_id order_id request_id stage created_at").lean();
    const byOrder = new Map<string, Photo[]>();
    const byRequest = new Map<string, Photo[]>();
    for (const d of docs) {
      const [map, id] = d.order_id ? [byOrder, String(d.order_id)] : [byRequest, String(d.request_id)];
      map.set(id, [...(map.get(id) ?? []), photoOut(d, id)]);
    }
    const [orders, requests] = await Promise.all([
      Order.find({ _id: { $in: [...byOrder.keys()] } }).select("shop_id order_number order_status created_at customer_id").populate("customer_id", "name phone").lean(),
      OrderRequest.find({ _id: { $in: [...byRequest.keys()] } }).select("shop_id name phone created_at").lean(),
    ]);
    const entries: PhotoEntry[] = [
      ...orders.map((o) => {
        const c = o.customer_id as unknown as { name?: string; phone?: string } | null;
        return {
          id: String(o._id), shop_id: String(o.shop_id), order_number: o.order_number, order_status: o.order_status,
          created_at: o.created_at.toISOString(), photos: byOrder.get(String(o._id)) ?? [], name: c?.name ?? "", phone: c?.phone ?? "",
        };
      }),
      ...requests.map((r) => ({
        id: String(r._id), shop_id: String(r.shop_id), order_number: null, order_status: null,
        created_at: r.created_at.toISOString(), photos: byRequest.get(String(r._id)) ?? [], name: r.name, phone: r.phone,
      })),
    ];
    return NextResponse.json(groupPhotos(entries, search, offset, limit));
  } catch (e) {
    return errorResponse(e);
  }
}
