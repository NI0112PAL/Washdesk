import { NextRequest, NextResponse } from "next/server";
import { Order, Customer, ServiceItem, Store, Payment, OrderEvent, Counter } from "@/lib/mongodb/models";
import { assertStore, errorResponse, requireUser } from "@/lib/access";
import crypto from "crypto";
import { deliverySettings, quoteDelivery } from "@/lib/delivery";
import { isDob } from "@/lib/dates";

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
  const pickup = input.pickup === true;
  const km = input.distanceKm === null || input.distanceKm === undefined || input.distanceKm === "" ? null : Number(input.distanceKm);
  if (km !== null && !(Number.isFinite(km) && km >= 0 && km <= 500)) {
    return NextResponse.json({ error: "Invalid distance" }, { status: 400 });
  }
  if (!storeId || !phone || !name || !Array.isArray(items) || !items.length || !deliveryDate) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }
  if (!items.every((it: { qty: unknown }) => Number.isInteger(it.qty) && (it.qty as number) > 0 && (it.qty as number) <= 999)) {
    return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
  }
  if (method && !["cash", "upi", "card"].includes(method)) return NextResponse.json({ error: "Invalid payment method" }, { status: 400 });
  if (input.dob && !isDob(input.dob)) return NextResponse.json({ error: "Enter a valid date of birth" }, { status: 400 });
  const dob: string | null = input.dob || null;
  await assertStore(a, storeId, "orders.create");
  const store = await Store.findById(storeId).lean();
  if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

  let customer = await Customer.findOne({ org_id: store.org_id, phone }).lean();
  if (!customer) {
    customer = await Customer.create({ org_id: store.org_id, shop_id: storeId, phone, name, address: address || "", dob });
    customer = customer.toObject();
  } else if (customer.name !== name || (address && customer.address !== address) || (dob && customer.dob !== dob)) {
    await Customer.findByIdAndUpdate(customer._id, { name, ...(address ? { address } : {}), ...(dob ? { dob } : {}) });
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

  const itemsTotal = orderItems.reduce((sum: number, it: { qty: number; price: number }) => sum + it.qty * it.price, 0);
  // Pick & drop charge from the store's own rules (staff set the km; unknown km bills only Fast).
  // Staff chose to deliver, so no max-range cap here (that guard is for the public order page).
  const rules = deliverySettings(store.delivery);
  const express = pickup && input.express === true && rules.express_enabled;
  const quote = pickup ? quoteDelivery({ ...rules, max_km: Infinity }, { subtotal: itemsTotal, km, express }) : null;
  const deliveryFee = quote?.delivery_fee ?? 0;
  const expressFee = quote?.express_fee ?? 0;
  const totalAmount = itemsTotal + deliveryFee + expressFee;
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
    pickup,
    express,
    distance_km: pickup && km !== null ? Math.round(km * 10) / 10 : null,
    delivery_fee: deliveryFee,
    express_fee: expressFee,
    created_at: createdAt ? new Date(createdAt) : new Date(),
  });

  await OrderEvent.create({ order_id: order._id, from_status: null, to_status: "Received", changed_by: user.id });

  if (advancePaid > 0) {
    await Payment.create({ shop_id: storeId, order_id: order._id, amount: advancePaid, method: method || "cash", received_by: user.id });
  }

  return NextResponse.json({ id: String(order._id), order_number: orderNumber, public_token: publicToken });
}
