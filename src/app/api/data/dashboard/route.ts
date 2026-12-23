import { NextRequest, NextResponse } from "next/server";
import { Order, Payment } from "@/lib/mongodb/models";
import { assertStores, errorResponse, oids, requireUser } from "@/lib/access";

export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { storeIds } = await request.json();
    if (!storeIds?.length) {
      return NextResponse.json({ orders_today: 0, ready: 0, in_progress: 0, overdue: 0, collected_today: 0, dues_total: 0 });
    }
    await assertStores(a, storeIds, "orders.view");

    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const now = new Date().toISOString();
    // aggregate() does not cast strings to ObjectId, so cast here.
    const filter = { shop_id: { $in: oids(storeIds) } };

    const [ordersToday, ready, inProgress, overdue, dues, paymentsToday] = await Promise.all([
      Order.countDocuments({ ...filter, created_at: { $gte: dayStart } }),
      Order.countDocuments({ ...filter, order_status: "Ready" }),
      Order.countDocuments({ ...filter, order_status: { $in: ["Received", "Processing"] } }),
      Order.countDocuments({ ...filter, order_status: { $ne: "Delivered" }, delivery_date: { $lt: now } }),
      Order.aggregate([{ $match: { ...filter, balance_amount: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: "$balance_amount" } } }]),
      Payment.aggregate([{ $match: { ...filter, created_at: { $gte: dayStart } } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
    ]);

    return NextResponse.json({
      orders_today: ordersToday,
      ready,
      in_progress: inProgress,
      overdue,
      collected_today: paymentsToday[0]?.total ?? 0,
      dues_total: dues[0]?.total ?? 0,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
