import { NextRequest, NextResponse } from "next/server";
import { Order, Customer, Store, Payment, OrderEvent, OrderPhoto } from "@/lib/mongodb/models";
import type { OrderStatus } from "@/lib/types/database";
import { assertStore, assertStores, errorResponse, escapeRegex, isId, requireUser } from "@/lib/access";
import { deliverySettings, orderDeliveryOut } from "@/lib/delivery";
import { photoUrl } from "@/lib/photos";

export async function GET(request: NextRequest) {
  try {
    return await detail(request);
  } catch (e) {
    return errorResponse(e);
  }
}

async function detail(request: NextRequest) {
  const a = await requireUser();
  const id = request.nextUrl.searchParams.get("id");
  if (!isId(id)) return NextResponse.json({ detail: null });
  const order = await Order.findById(id).populate("customer_id").lean();
  if (!order) return NextResponse.json({ detail: null });
  await assertStore(a, String(order.shop_id), "orders.view");
  const store = await Store.findById(order.shop_id).lean();
  const [payments, events, photos] = await Promise.all([
    Payment.find({ order_id: id }).sort({ created_at: 1 }).lean(),
    OrderEvent.find({ order_id: id }).sort({ created_at: 1 }).lean(),
    OrderPhoto.find({ order_id: id }).select("stage created_at").sort({ created_at: 1 }).lean(),
  ]);
  const c = order.customer_id as Record<string, unknown> | null;
  const orderOut = {
    id: String(order._id),
    shop_id: String(order.shop_id),
    order_number: order.order_number,
    public_token: order.public_token,
    customer_id: c && c._id ? String(c._id) : String(order.customer_id),
    items: order.items,
    total_amount: order.total_amount,
    advance_paid: order.advance_paid,
    balance_amount: order.balance_amount,
    payment_status: order.payment_status,
    order_status: order.order_status,
    delivery_date: order.delivery_date,
    ...orderDeliveryOut(order),
    created_at: order.created_at instanceof Date ? order.created_at.toISOString() : order.created_at,
    customer: c && c._id ? { id: String(c._id), org_id: String(c.org_id), shop_id: String(c.shop_id), phone: c.phone, name: c.name, address: c.address || "" } : undefined,
  };
  return NextResponse.json({
    detail: {
      order: orderOut,
      store: store ? {
        id: String(store._id), org_id: String(store.org_id), code: store.code, name: store.name, slug: store.slug,
        logo_url: store.logo_url, phone: store.phone, address: store.address, upi_id: store.upi_id,
        whatsapp_enabled: store.whatsapp_enabled, whatsapp_provider: store.whatsapp_provider,
        lat: store.lat ?? null, lng: store.lng ?? null, delivery: deliverySettings(store.delivery),
        created_at: store.created_at instanceof Date ? store.created_at.toISOString() : store.created_at,
      } : null,
      payments: payments.map((p) => ({
        id: String(p._id), shop_id: String(p.shop_id), order_id: String(p.order_id),
        amount: p.amount, method: p.method, received_by: p.received_by,
        created_at: p.created_at instanceof Date ? p.created_at.toISOString() : p.created_at,
      })),
      photos: photos.map((p) => ({ id: String(p._id), stage: p.stage, url: photoUrl(String(p._id)), created_at: p.created_at.toISOString() })),
      events: events.map((e) => ({
        id: String(e._id), order_id: String(e.order_id), from_status: e.from_status,
        to_status: e.to_status, changed_by: e.changed_by,
        created_at: e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at,
      })),
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    return await list(request);
  } catch (e) {
    return errorResponse(e);
  }
}

async function list(request: NextRequest) {
  const a = await requireUser();
  const q = await request.json();
  const { storeIds, status, payment, overdueOnly, search } = q;
  const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 200);
  const offset = Math.max(Number(q.offset) || 0, 0);
  if (!storeIds?.length) return NextResponse.json({ orders: [], total: 0, counts: { all: 0, Received: 0, Processing: 0, Ready: 0, Delivered: 0 } });
  const orgIds = await assertStores(a, storeIds, "orders.view");

  const baseFilter: Record<string, unknown> = { shop_id: { $in: storeIds } };
  if (payment === "due") baseFilter.balance_amount = { $gt: 0 };
  else if (payment && payment !== "all") baseFilter.payment_status = payment;
  if (overdueOnly) {
    baseFilter.order_status = { $ne: "Delivered" };
    baseFilter.delivery_date = { $lt: new Date().toISOString() };
  }

  if (search) {
    const s = String(search).trim().replace(/^wd-/i, "").slice(0, 60);
    if (s) {
      const parts: Record<string, unknown>[] = [];
      if (/^\d+$/.test(s) && s.length <= 7) parts.push({ order_number: Number(s) });
      const rx = { $regex: escapeRegex(s), $options: "i" };
      const customers = await Customer.find({ org_id: { $in: orgIds }, $or: [{ name: rx }, { phone: rx }] }).select("_id").limit(300).lean();
      if (customers.length) parts.push({ customer_id: { $in: customers.map((c) => c._id) } });
      if (parts.length) baseFilter.$or = parts;
      else baseFilter._id = null;
    }
  }

  const statusFilter = { ...baseFilter };
  if (status && status !== "all") statusFilter.order_status = status;

  const [orders, total, ...countResults] = await Promise.all([
    Order.find(statusFilter).populate("customer_id").sort({ created_at: -1 }).skip(offset).limit(limit).lean(),
    Order.countDocuments(statusFilter),
    ...["Received", "Processing", "Ready", "Delivered"].map((st) => Order.countDocuments({ ...baseFilter, order_status: st })),
  ]);

  const statuses: OrderStatus[] = ["Received", "Processing", "Ready", "Delivered"];
  const counts: Record<string, number> = { all: 0 };
  statuses.forEach((st, i) => {
    counts[st] = countResults[i];
    counts.all += countResults[i];
  });

  const mapped = orders.map((o) => {
    const c = o.customer_id as Record<string, unknown> | null;
    return {
      id: String(o._id),
      shop_id: String(o.shop_id),
      order_number: o.order_number,
      public_token: o.public_token,
      customer_id: c && c._id ? String(c._id) : String(o.customer_id),
      items: o.items,
      total_amount: o.total_amount,
      advance_paid: o.advance_paid,
      balance_amount: o.balance_amount,
      payment_status: o.payment_status,
      order_status: o.order_status,
      delivery_date: o.delivery_date,
      ...orderDeliveryOut(o),
      created_at: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
      customer: c && c._id ? { id: String(c._id), org_id: String(c.org_id), shop_id: String(c.shop_id), phone: c.phone, name: c.name, address: c.address || "" } : undefined,
    };
  });

  return NextResponse.json({ orders: mapped, total, counts });
}
