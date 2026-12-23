import { NextRequest, NextResponse } from "next/server";
import { Order, Payment } from "@/lib/mongodb/models";
import { assertStore, errorResponse, isId, requireUser } from "@/lib/access";

const METHODS = ["cash", "upi", "card"];

export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { orderId, amount, method = "cash" } = await request.json();
    const amt = Number(amount);
    if (!isId(orderId) || !(amt > 0) || !METHODS.includes(method)) {
      return NextResponse.json({ error: "Invalid payment" }, { status: 400 });
    }
    const order = await Order.findById(orderId).lean();
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    await assertStore(a, String(order.shop_id), "payments.record");
    if (amt > order.balance_amount) return NextResponse.json({ error: "Amount is more than the balance due" }, { status: 400 });

    // Conditional update so two cashiers can't both collect the same balance.
    const updated = await Order.findOneAndUpdate(
      { _id: orderId, balance_amount: { $gte: amt } },
      [
        { $set: { advance_paid: { $add: ["$advance_paid", amt] }, balance_amount: { $subtract: ["$balance_amount", amt] } } },
        { $set: { payment_status: { $cond: [{ $lte: ["$balance_amount", 0] }, "Paid", "Partial"] } } },
      ],
      { returnDocument: "after", updatePipeline: true }
    );
    if (!updated) return NextResponse.json({ error: "Amount is more than the balance due" }, { status: 409 });

    await Payment.create({ shop_id: order.shop_id, order_id: orderId, amount: amt, method, received_by: a.user.id });
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
