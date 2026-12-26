import { NextRequest, NextResponse } from "next/server";
import { isMongoConfigured } from "@/lib/demo-data";
import { addDemoRequest, listDemoRequests, newTrackingToken, quoteRequest, setDemoRequestStatus, validateRequest } from "@/lib/data/demo-requests";
import { findStoreBySlug } from "@/lib/data/public-store";
import { OrderPhoto, OrderRequest, ServiceItem } from "@/lib/mongodb/models";
import type { RequestStatus } from "@/lib/types/database";

/** The page is public, so one shop's database cannot be flooded with pictures (orders still go through). */
const MAX_PHOTOS_PER_SHOP_PER_DAY = 300;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const slug = typeof body.slug === "string" ? body.slug : "";
    const input = validateRequest(body);

    if (!isMongoConfigured()) {
      if (slug !== "demo") return NextResponse.json({ error: "Shop not found" }, { status: 404 });
      const req = addDemoRequest(input);
      return NextResponse.json({ ok: true, id: req.id, token: req.public_token, photos: req.photos?.length ?? 0 });
    }

    const store = await findStoreBySlug(slug); // null for "demo" when the database is down: handled below
    if (!store) {
      // Demo page (/order/demo) with no real "demo" shop in the DB: keep the request in memory, like demo mode.
      if (slug !== "demo") return NextResponse.json({ error: "Shop not found" }, { status: 404 });
      const req = addDemoRequest(input);
      return NextResponse.json({ ok: true, id: req.id, token: req.public_token, photos: req.photos?.length ?? 0 });
    }

    // Price every line from the shop's own rate list (never trust prices from the browser).
    const services = await ServiceItem.find({ shop_id: store._id }).lean();
    const items = input.items.map((i) => {
      const svc = services.find((s) => String(s._id) === i.service_id);
      if (!svc) throw new Error("Unknown item");
      return { service_id: String(svc._id), item_name: svc.item_name, service_type: svc.service_type, qty: i.qty, price: svc.price };
    });
    const estTotal = items.reduce((a, it) => a + it.qty * it.price, 0);
    const req = await OrderRequest.create({
      shop_id: store._id,
      name: input.name,
      phone: input.phone,
      address: input.address || "",
      pickup: input.pickup || false,
      note: input.note || "",
      items,
      est_total: estTotal,
      status: "new",
      public_token: newTrackingToken(),
      dob: input.dob,
      wanted_date: input.wanted_date,
      ...quoteRequest(store, input, estTotal),
    });
    // The order matters more than its photos: a photo problem is reported, never fatal.
    let photos = 0;
    if (input.photos.length > 0) {
      try {
        const recent = await OrderPhoto.countDocuments({ shop_id: store._id, stage: "customer", created_at: { $gte: new Date(Date.now() - 24 * 3600 * 1000) } });
        if (recent + input.photos.length <= MAX_PHOTOS_PER_SHOP_PER_DAY) {
          photos = (await OrderPhoto.insertMany(input.photos.map((data) => ({ shop_id: store._id, request_id: req._id, stage: "customer", data })))).length;
        }
      } catch (e) {
        console.error("Saving customer photos failed:", e);
      }
    }
    return NextResponse.json({ ok: true, id: String(req._id), token: req.public_token, photos });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Bad request" }, { status: 400 });
  }
}

// GET and PATCH serve the in-memory demo inbox: only orders placed on /order/demo, never a real shop's requests
// (those are in MongoDB behind /api/data/requests). They stay on with MongoDB configured, because the demo
// Store Admin (a browser-side demo with no server login) reads the demo shop's customer orders from here.
export async function GET() {
  return NextResponse.json({ requests: listDemoRequests() });
}

export async function PATCH(request: NextRequest) {
  try {
    const { id, status, orderId, order } = await request.json();
    if (!["new", "converted", "dismissed"].includes(status)) throw new Error("Invalid status");
    setDemoRequestStatus(String(id), status as RequestStatus, typeof orderId === "string" ? orderId : undefined, order);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Bad request" }, { status: 400 });
  }
}
