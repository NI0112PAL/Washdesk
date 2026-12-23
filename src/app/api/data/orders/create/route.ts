import { NextRequest, NextResponse } from "next/server";
import { Order, Customer, ServiceItem, Store, Payment, OrderEvent, Counter } from "@/lib/mongodb/models";
import { assertStore, errorResponse, requireUser } from "@/lib/access";
import crypto from "crypto";

export async function POST(request: NextRequest) {
  try {
    return await create(request);
  } catch (e) {
    return errorResponse(e);
  }
}

async function create(request: NextRequest) {
  const a = await requireUser();
  const user = a.user;
  const input = await request.json();
  const { storeId, phone, name, address, items, advance, method, deliveryDate, createdAt } = input;
  if (!storeId || !phone || !name || !Array.isArray(items) || !items.length || !deliveryDate) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }
  if (!items.every((it: { qty: unknown }) => Number.isInteger(it.qty) && (it.qty as number) > 0 && (it.qty as number) <= 999)) {
    return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
  }
  if (method && !["cash", "upi", "card"].includes(method)) return NextResponse.json({ error: "Invalid payment method" }, { status: 400 });
  await assertStore(a, storeId, "orders.create");
  const store = await Store.findById(storeId).lean();
  if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

  let customer = await Customer.findOne({ org_id: store.org_id, phone }).lean();
  if (!customer) {
    customer = await Customer.create({ org_id: store.org_id, shop_id: storeId, phone, name, address: address || "" });
    customer = customer.toObject();
  } else if (customer.name !== name || (address && customer.address !== address)) {
    await Customer.findByIdAndUpdate(customer._id, { name, ...(address ? { address } : {}) });
  }

  const services = await ServiceItem.find({ shop_id: storeId }).lean();
  const known = new Set(services.map((s) => String(s._id)));
  if (!items.every((it: { service_id: string }) => known.has(it.service_id))) {
    return NextResponse.json({ error: "Unknown service in order" }, { status: 400 });
  }
  const orderItems = items.map((it: { service_id: string; qty: number; notes?: string }) => {
    const svc = services.find((s) => String(s._id) === it.service_id);
    return {
      item_name: svc?.item_name ?? "Item",
      service_type: svc?.service_type ?? "Wash & Fold",
      qty: it.qty,
      price: svc?.price ?? 0,
      notes: it.notes ?? null,
    };
  });

  const totalAmount = orderItems.reduce((sum: number, it: { qty: number; price: number }) => sum + it.qty * it.price, 0);
  const advancePaid = Math.min(Math.max(Number(advance) || 0, 0), totalAmount);
  const balanceAmount = totalAmount - advancePaid;

  const counter = await Counter.findByIdAndUpdate(`order_${storeId}`, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  const orderNumber = counter.seq;
  const publicToken = crypto.randomBytes(16).toString("hex");

  const order = await Order.create({
    shop_id: storeId,
    order_number: orderNumber,
    public_token: publicToken,
    customer_id: customer!._id,
    items: orderItems,
    total_amount: totalAmount,
    advance_paid: advancePaid,
    balance_amount: balanceAmount,
    payment_status: advancePaid >= totalAmount ? "Paid" : advancePaid > 0 ? "Partial" : "Unpaid",
    order_status: "Received",
    delivery_date: deliveryDate,
    created_at: createdAt ? new Date(createdAt) : new Date(),
  });

  await OrderEvent.create({ order_id: order._id, from_status: null, to_status: "Received", changed_by: user.id });

  if (advancePaid > 0) {
    await Payment.create({ shop_id: storeId, order_id: order._id, amount: advancePaid, method: method || "cash", received_by: user.id });
  }

  return NextResponse.json({ id: String(order._id), order_number: orderNumber, public_token: publicToken });
}
