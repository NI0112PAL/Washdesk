import { NextRequest, NextResponse } from "next/server";
import { Order, OrderEvent } from "@/lib/mongodb/models";
import { ORDER_STATUSES } from "@/lib/types/database";
import { assertStore, errorResponse, isId, requireUser } from "@/lib/access";

export async function PATCH(request: NextRequest) {
  try {
    const a = await requireUser();
    const { id, status } = await request.json();
    if (!isId(id) || !ORDER_STATUSES.includes(status)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const order = await Order.findById(id);
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    await assertStore(a, String(order.shop_id), "orders.updateStatus");
    const fromStatus = order.order_status;
    if (fromStatus === status) return NextResponse.json({ success: true });
    order.order_status = status;
    await order.save();
    await OrderEvent.create({ order_id: id, from_status: fromStatus, to_status: status, changed_by: a.user.id });
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
