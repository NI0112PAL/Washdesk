import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connection";
import { Organization, Store, Plan, Order, Payment } from "@/lib/mongodb/models";
import { getSessionUser } from "@/lib/auth";
import { computeOverview, istStartOfToday, istWindowStart } from "@/lib/admin-overview";

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ? String(d) : "");

/** Super Admin dashboard: businesses, subscription income and order revenue across every business. */
export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await connectDB();

  const now = new Date();
  const since = istWindowStart(now);
  const dayStart = istStartOfToday(now);
  const monthOf = (field: string) => ({ $dateToString: { format: "%Y-%m", date: field, timezone: "+05:30" } });

  const [orgs, stores, plans, shopTotals, shopMonths, paymentMonths, todayOrders, todayPayments] = await Promise.all([
    Organization.find().lean(),
    Store.find().select("org_id whatsapp_enabled").lean(),
    Plan.find().select("name price duration_days").lean(),
    Order.aggregate<{ _id: unknown; orders: number; billed: number; pending: number; last: Date | null }>([
      { $group: { _id: "$shop_id", orders: { $sum: 1 }, billed: { $sum: "$total_amount" }, pending: { $sum: "$balance_amount" }, last: { $max: "$created_at" } } },
    ]),
    Order.aggregate<{ _id: { shop: unknown; month: string }; orders: number; billed: number }>([
      { $match: { created_at: { $gte: since } } },
      { $group: { _id: { shop: "$shop_id", month: monthOf("$created_at") }, orders: { $sum: 1 }, billed: { $sum: "$total_amount" } } },
    ]),
    Payment.aggregate<{ _id: string; collected: number }>([
      { $match: { created_at: { $gte: since } } },
      { $group: { _id: monthOf("$created_at"), collected: { $sum: "$amount" } } },
    ]),
    Order.aggregate<{ orders: number; billed: number }>([
      { $match: { created_at: { $gte: dayStart } } },
      { $group: { _id: null, orders: { $sum: 1 }, billed: { $sum: "$total_amount" } } },
    ]),
    Payment.aggregate<{ collected: number }>([
      { $match: { created_at: { $gte: dayStart } } },
      { $group: { _id: null, collected: { $sum: "$amount" } } },
    ]),
  ]);

  const overview = computeOverview({
    now,
    orgs: orgs.map((o) => ({
      id: String(o._id), name: o.name, plan: o.plan, plan_id: o.plan_id ? String(o.plan_id) : null,
      subscription_status: o.subscription_status, valid_till: o.valid_till, created_at: iso(o.created_at),
    })),
    stores: stores.map((s) => ({ id: String(s._id), org_id: String(s.org_id), whatsapp_enabled: !!s.whatsapp_enabled })),
    plans: plans.map((p) => ({ id: String(p._id), name: p.name, price: p.price, duration_days: p.duration_days })),
    shopTotals: shopTotals.map((r) => ({ shop_id: String(r._id), orders: r.orders, billed: r.billed, pending: r.pending, last_order_at: r.last ? iso(r.last) : null })),
    shopMonths: shopMonths.map((r) => ({ shop_id: String(r._id.shop), month: r._id.month, orders: r.orders, billed: r.billed })),
    paymentMonths: paymentMonths.map((r) => ({ month: r._id, collected: r.collected })),
    today: { orders: todayOrders[0]?.orders ?? 0, billed: todayOrders[0]?.billed ?? 0, collected: todayPayments[0]?.collected ?? 0 },
  });

  return NextResponse.json({ overview });
}
