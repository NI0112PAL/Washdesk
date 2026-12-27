import { NextRequest, NextResponse } from "next/server";
import { isMongoConfigured } from "@/lib/demo-data";
import { addDemoRequest, listDemoRequests, quoteRequest, setDemoRequestStatus, validateRequest } from "@/lib/data/demo-requests";
import { findStoreBySlug } from "@/lib/data/public-store";
import { OrderRequest, ServiceItem } from "@/lib/mongodb/models";
import type { RequestStatus } from "@/lib/types/database";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const slug = typeof body.slug === "string" ? body.slug : "";
    const input = validateRequest(body);

    if (!isMongoConfigured()) {
      if (slug !== "demo") return NextResponse.json({ error: "Shop not found" }, { status: 404 });
      const req = addDemoRequest(input);
      return NextResponse.json({ ok: true, id: req.id });
    }

    const store = await findStoreBySlug(slug); // null for "demo" when the database is down: handled below
    if (!store) {
      // Demo page (/order/demo) with no real "demo" shop in the DB: keep the request in memory, like demo mode.
      if (slug !== "demo") return NextResponse.json({ error: "Shop not found" }, { status: 404 });
      const req = addDemoRequest(input);
      return NextResponse.json({ ok: true, id: req.id });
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
      dob: input.dob,
      delivery_date: input.delivery_date,
      items,
      est_total: estTotal,
      status: "new",
      ...quoteRequest(store, input, estTotal),
    });
    return NextResponse.json({ ok: true, id: String(req._id) });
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
    const { id, status, orderId } = await request.json();
    if (!["new", "converted", "dismissed"].includes(status)) throw new Error("Invalid status");
    setDemoRequestStatus(String(id), status as RequestStatus, typeof orderId === "string" ? orderId : undefined);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Bad request" }, { status: 400 });
  }
}
