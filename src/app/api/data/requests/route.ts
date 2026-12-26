import { NextRequest, NextResponse } from "next/server";
import { OrderPhoto, OrderRequest } from "@/lib/mongodb/models";
import { assertStore, assertStores, errorResponse, isId, requireUser } from "@/lib/access";
import { requestDeliveryOut } from "@/lib/delivery";
import { photoUrl } from "@/lib/photos";
import type { OrderPhoto as Photo } from "@/lib/types/database";

/** Photos the customers attached, by request id. */
async function photosFor(ids: unknown[]): Promise<Map<string, Photo[]>> {
  const out = new Map<string, Photo[]>();
  const docs = await OrderPhoto.find({ request_id: { $in: ids } }).select("request_id stage created_at").sort({ created_at: 1 }).lean();
  for (const p of docs) {
    const key = String(p.request_id);
    out.set(key, [...(out.get(key) ?? []), { id: String(p._id), stage: p.stage, url: photoUrl(String(p._id)), created_at: p.created_at.toISOString() }]);
  }
  return out;
}

const extrasOut = (r: Record<string, unknown>) => ({ dob: (r.dob as string) ?? null, wanted_date: (r.wanted_date as string) ?? null });

const STATUSES = ["new", "converted", "dismissed"];

export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const isCount = request.nextUrl.searchParams.get("count") === "true";
    const id = request.nextUrl.searchParams.get("id");

    if (id) {
      const req = isId(id) ? await OrderRequest.findById(id).lean() : null;
      if (!req) return NextResponse.json({ request: null });
      await assertStore(a, String(req.shop_id), "orders.view");
      return NextResponse.json({
        request: {
          id: String(req._id), shop_id: String(req.shop_id), name: req.name, phone: req.phone,
          address: req.address, pickup: req.pickup, note: req.note, items: req.items,
          est_total: req.est_total, status: req.status, order_id: req.order_id ? String(req.order_id) : null,
          ...requestDeliveryOut(req), ...extrasOut(req), photos: (await photosFor([req._id])).get(String(req._id)) ?? [],
          created_at: req.created_at instanceof Date ? req.created_at.toISOString() : req.created_at,
        },
      });
    }

    const storeIds = (request.nextUrl.searchParams.get("storeIds") || "").split(",").filter(Boolean);
    if (!storeIds.length) return NextResponse.json(isCount ? { count: 0 } : { requests: [] });
    await assertStores(a, storeIds, "orders.view");

    if (isCount) {
      const count = await OrderRequest.countDocuments({ shop_id: { $in: storeIds }, status: "new" });
      return NextResponse.json({ count });
    }

    const view = request.nextUrl.searchParams.get("view") || "new";
    const filter: Record<string, unknown> = { shop_id: { $in: storeIds } };
    filter.status = view === "done" ? { $ne: "new" } : "new";

    const requests = await OrderRequest.find(filter).sort({ created_at: -1 }).limit(200).lean();
    const photos = await photosFor(requests.map((r) => r._id));
    const mapped = requests.map((r) => ({
      id: String(r._id), shop_id: String(r.shop_id), name: r.name, phone: r.phone,
      address: r.address, pickup: r.pickup, note: r.note, items: r.items,
      est_total: r.est_total, status: r.status, order_id: r.order_id ? String(r.order_id) : null,
      ...requestDeliveryOut(r), ...extrasOut(r), photos: photos.get(String(r._id)) ?? [],
      created_at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    }));
    return NextResponse.json({ requests: mapped });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const a = await requireUser();
    const { id, status, orderId } = await request.json();
    if (!isId(id) || !STATUSES.includes(status) || (orderId && !isId(orderId))) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const req = await OrderRequest.findById(id).select("shop_id").lean();
    if (!req) return NextResponse.json({ error: "Request not found" }, { status: 404 });
    await assertStore(a, String(req.shop_id), "orders.create");
    await OrderRequest.findByIdAndUpdate(id, { status, ...(orderId ? { order_id: orderId } : {}) });
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
