import { NextRequest, NextResponse } from "next/server";
import { Order, Payment, Store } from "@/lib/mongodb/models";
import { assertStores, errorResponse, oids, requireUser } from "@/lib/access";

export async function POST(request: NextRequest) {
  try {
    return await report(request);
  } catch (e) {
    return errorResponse(e);
  }
}

async function report(request: NextRequest) {
  const a = await requireUser();
  const { storeIds, from, to } = await request.json();
  if (!storeIds?.length) {
    return NextResponse.json({ collected: 0, orders_count: 0, orders_value: 0, dues_total: 0, by_day: [], by_store: [], by_service: [], top_items: [] });
  }
  await assertStores(a, storeIds, "reports.view");

  const fromDate = new Date(from);
  const toDate = new Date(to);
  const filter = { shop_id: { $in: storeIds }, created_at: { $gte: fromDate, $lte: toDate } };

  const [payments, orders, stores, duesAgg] = await Promise.all([
    Payment.find({ shop_id: { $in: storeIds }, created_at: { $gte: fromDate, $lte: toDate } }).lean(),
    Order.find(filter).lean(),
    Store.find({ _id: { $in: storeIds } }).lean(),
    Order.aggregate([{ $match: { shop_id: { $in: oids(storeIds) }, balance_amount: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: "$balance_amount" } } }]),
  ]);

  const collected = payments.reduce((a, p) => a + p.amount, 0);
  const ordersValue = orders.reduce((a, o) => a + o.total_amount, 0);

  const byDayMap: Record<string, number> = {};
  payments.forEach((p) => {
    const day = (p.created_at instanceof Date ? p.created_at.toISOString() : String(p.created_at)).slice(0, 10);
    byDayMap[day] = (byDayMap[day] || 0) + p.amount;
  });
  const by_day = Object.entries(byDayMap).sort().map(([day, c]) => ({ day, collected: c }));

  const storeMap = new Map(stores.map((s) => [String(s._id), s.name]));
  const byStoreMap: Record<string, { collected: number; orders_count: number; orders_value: number; dues: number }> = {};
  storeIds.forEach((sid: string) => {
    byStoreMap[sid] = { collected: 0, orders_count: 0, orders_value: 0, dues: 0 };
  });
  orders.forEach((o) => {
    const sid = String(o.shop_id);
    if (byStoreMap[sid]) {
      byStoreMap[sid].orders_count++;
      byStoreMap[sid].orders_value += o.total_amount;
      byStoreMap[sid].dues += o.balance_amount;
    }
  });
  payments.forEach((p) => {
    const sid = String(p.shop_id);
    if (byStoreMap[sid]) byStoreMap[sid].collected += p.amount;
  });
  const by_store = Object.entries(byStoreMap).map(([sid, v]) => ({ shop_id: sid, name: storeMap.get(sid) || "", ...v }));

  const byServiceMap: Record<string, { qty: number; amount: number }> = {};
  const topItemMap: Record<string, { qty: number; amount: number }> = {};
  orders.forEach((o) => {
    (o.items || []).forEach((it: { service_type: string; item_name: string; qty: number; price: number }) => {
      const st = it.service_type;
      if (!byServiceMap[st]) byServiceMap[st] = { qty: 0, amount: 0 };
      byServiceMap[st].qty += it.qty;
      byServiceMap[st].amount += it.qty * it.price;
      const in_ = it.item_name;
      if (!topItemMap[in_]) topItemMap[in_] = { qty: 0, amount: 0 };
      topItemMap[in_].qty += it.qty;
      topItemMap[in_].amount += it.qty * it.price;
    });
  });

  return NextResponse.json({
    collected,
    orders_count: orders.length,
    orders_value: ordersValue,
    dues_total: duesAgg[0]?.total ?? 0,
    by_day,
    by_store,
    by_service: Object.entries(byServiceMap).map(([service_type, v]) => ({ service_type, ...v })),
    top_items: Object.entries(topItemMap).sort((a, b) => b[1].qty - a[1].qty).slice(0, 10).map(([item_name, v]) => ({ item_name, ...v })),
  });
}
