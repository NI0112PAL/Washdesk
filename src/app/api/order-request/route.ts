import { NextRequest, NextResponse } from "next/server";
import { isMongoConfigured } from "@/lib/demo-data";
import { addDemoRequest, listDemoRequests, setDemoRequestStatus, validateRequest } from "@/lib/data/demo-requests";
import { connectDB } from "@/lib/mongodb/connection";
import { Store, OrderRequest } from "@/lib/mongodb/models";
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

    await connectDB();
    const store = await Store.findOne({ slug }).lean();
    if (!store) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

    const estTotal = (input.items as unknown as { qty: number; price: number }[]).reduce((a: number, it) => a + it.qty * (it.price || 0), 0);
    const req = await OrderRequest.create({
      shop_id: store._id,
      name: input.name,
      phone: input.phone,
      address: input.address || "",
      pickup: input.pickup || false,
      note: input.note || "",
      items: input.items,
      est_total: estTotal,
      status: "new",
    });
    return NextResponse.json({ ok: true, id: String(req._id) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Bad request" }, { status: 400 });
  }
}

export async function GET() {
  if (isMongoConfigured()) return NextResponse.json({ error: "Not available" }, { status: 404 });
  return NextResponse.json({ requests: listDemoRequests() });
}

export async function PATCH(request: NextRequest) {
  if (isMongoConfigured()) return NextResponse.json({ error: "Not available" }, { status: 404 });
  try {
    const { id, status, orderId } = await request.json();
    if (!["new", "converted", "dismissed"].includes(status)) throw new Error("Invalid status");
    setDemoRequestStatus(String(id), status as RequestStatus, typeof orderId === "string" ? orderId : undefined);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Bad request" }, { status: 400 });
  }
}
