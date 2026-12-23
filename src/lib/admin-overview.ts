/**
 * Super Admin dashboard numbers. One calculation for both data sources: the Mongo API route feeds it
 * pre-aggregated rows, the demo repo feeds it rows built from its in-memory orders.
 * Days and months are counted in India time (IST, +05:30, no daylight saving).
 */

export const OVERVIEW_MONTHS = 6;
export const EXPIRING_SOON_DAYS = 7;
const IST_OFFSET_MS = 330 * 60000;

export interface OverviewMonth {
  /** YYYY-MM */
  month: string;
  billed: number;
  collected: number;
  orders: number;
}

export interface OverviewBusiness {
  id: string;
  name: string;
  plan: string;
  status: "active" | "expired";
  valid_till: string;
  /** Negative once the validity date has passed. */
  days_left: number;
  /** Subscription income per month from this business (0 when expired or its plan has no price). */
  mrr: number;
  stores: number;
  orders: number;
  billed: number;
  collected: number;
  pending: number;
  month_billed: number;
  last_order_at: string | null;
  created_at: string;
}

export interface OverviewStore {
  shop_id: string;
  orders: number;
  billed: number;
  pending: number;
  month_billed: number;
  last_order_at: string | null;
}

export interface AdminOverview {
  businesses: { total: number; active: number; expired: number; expiring_soon: number; new_this_month: number };
  stores: { total: number; whatsapp_enabled: number; without_orders: number };
  subscription: {
    /** Expected subscription income per month from active businesses. */
    mrr: number;
    arr: number;
    /** Active businesses whose plan has no matching priced plan. */
    unpriced: number;
    by_plan: { plan: string; businesses: number; active: number; price: number | null; duration_days: number | null; mrr: number }[];
  };
  orders: {
    total: number;
    billed: number;
    collected: number;
    pending: number;
    avg_order_value: number;
    today_orders: number;
    today_billed: number;
    today_collected: number;
    month_orders: number;
    month_billed: number;
    month_collected: number;
    last_month_billed: number;
  };
  /** Oldest first, OVERVIEW_MONTHS entries ending with the current month. */
  monthly: OverviewMonth[];
  businesses_list: OverviewBusiness[];
  store_stats: OverviewStore[];
}

export interface OverviewInput {
  now: Date;
  orgs: { id: string; name: string; plan: string; plan_id?: string | null; subscription_status: "active" | "expired"; valid_till: string; created_at: string }[];
  stores: { id: string; org_id: string; whatsapp_enabled: boolean }[];
  plans: { id: string; name: string; price: number; duration_days: number }[];
  /** All-time order totals per store. */
  shopTotals: { shop_id: string; orders: number; billed: number; pending: number; last_order_at: string | null }[];
  /** Orders per store per month, for the last OVERVIEW_MONTHS months. */
  shopMonths: { shop_id: string; month: string; orders: number; billed: number }[];
  /** Payments received per month (all stores), for the last OVERVIEW_MONTHS months. */
  paymentMonths: { month: string; collected: number }[];
  today: { orders: number; billed: number; collected: number };
}

/* ---------- IST date helpers ---------- */

function istParts(d: Date) {
  const x = new Date(d.getTime() + IST_OFFSET_MS);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
}
const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM in IST. */
export function istMonthKey(d: Date): string {
  const p = istParts(d);
  return `${p.y}-${pad(p.m)}`;
}
/** YYYY-MM-DD in IST. */
export function istDayKey(d: Date): string {
  const p = istParts(d);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}
/** Instant at which today (IST) began. */
export function istStartOfToday(now: Date): Date {
  const p = istParts(now);
  return new Date(Date.UTC(p.y, p.m - 1, p.d) - IST_OFFSET_MS);
}
/** Instant at which the first of the oldest month in the overview window (IST) began. */
export function istWindowStart(now: Date): Date {
  const p = istParts(now);
  return new Date(Date.UTC(p.y, p.m - 1 - (OVERVIEW_MONTHS - 1), 1) - IST_OFFSET_MS);
}
/** Month keys of the overview window, oldest first. */
export function windowMonths(now: Date): string[] {
  const p = istParts(now);
  return Array.from({ length: OVERVIEW_MONTHS }, (_, i) => {
    const d = new Date(Date.UTC(p.y, p.m - 1 - (OVERVIEW_MONTHS - 1 - i), 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  });
}

function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(toDay + "T00:00:00Z") - Date.parse(fromDay + "T00:00:00Z")) / 86400000);
}

/* ---------- the calculation ---------- */

export function computeOverview(input: OverviewInput): AdminOverview {
  const { now, orgs, stores, plans } = input;
  const today = istDayKey(now);
  const months = windowMonths(now);
  const thisMonth = months[months.length - 1];
  const lastMonth = months[months.length - 2];

  const planFor = (o: OverviewInput["orgs"][number]) =>
    (o.plan_id && plans.find((p) => p.id === o.plan_id)) ||
    plans.find((p) => p.name.trim().toLowerCase() === (o.plan || "").trim().toLowerCase()) ||
    null;
  const monthlyPrice = (p: { price: number; duration_days: number }) =>
    p.duration_days > 0 ? (p.price * 30) / p.duration_days : p.price;

  const totals = new Map(input.shopTotals.map((s) => [s.shop_id, s]));
  const monthBilledByShop = new Map<string, number>();
  input.shopMonths.forEach((r) => {
    if (r.month === thisMonth) monthBilledByShop.set(r.shop_id, (monthBilledByShop.get(r.shop_id) ?? 0) + r.billed);
  });

  const store_stats: OverviewStore[] = stores.map((s) => {
    const t = totals.get(s.id);
    return {
      shop_id: s.id,
      orders: t?.orders ?? 0,
      billed: t?.billed ?? 0,
      pending: t?.pending ?? 0,
      month_billed: monthBilledByShop.get(s.id) ?? 0,
      last_order_at: t?.last_order_at ?? null,
    };
  });
  const statById = new Map(store_stats.map((s) => [s.shop_id, s]));

  const byPlan = new Map<string, AdminOverview["subscription"]["by_plan"][number]>();
  let mrr = 0;
  let unpriced = 0;

  const businesses_list: OverviewBusiness[] = orgs.map((o) => {
    const expired = o.subscription_status === "expired" || o.valid_till < today;
    const plan = planFor(o);
    const orgMrr = !expired && plan ? monthlyPrice(plan) : 0;
    if (!expired) {
      if (plan) mrr += orgMrr;
      else unpriced++;
    }
    const key = (plan?.name ?? o.plan ?? "—") || "—";
    const row = byPlan.get(key) ?? { plan: key, businesses: 0, active: 0, price: plan?.price ?? null, duration_days: plan?.duration_days ?? null, mrr: 0 };
    row.businesses++;
    if (!expired) row.active++;
    row.mrr += orgMrr;
    byPlan.set(key, row);

    const own = stores.filter((s) => s.org_id === o.id).map((s) => statById.get(s.id)!);
    const sum = (f: (s: OverviewStore) => number) => own.reduce((a, s) => a + f(s), 0);
    const billed = sum((s) => s.billed);
    const pending = sum((s) => s.pending);
    const last = own.map((s) => s.last_order_at).filter((x): x is string => !!x).sort().pop() ?? null;
    return {
      id: o.id,
      name: o.name,
      plan: plan?.name ?? o.plan,
      status: expired ? "expired" : "active",
      valid_till: o.valid_till,
      days_left: o.valid_till ? daysBetween(today, o.valid_till) : 0,
      mrr: Math.round(orgMrr),
      stores: own.length,
      orders: sum((s) => s.orders),
      billed,
      collected: billed - pending,
      pending,
      month_billed: sum((s) => s.month_billed),
      last_order_at: last,
      created_at: o.created_at,
    };
  });
  businesses_list.sort((a, b) => b.billed - a.billed || a.name.localeCompare(b.name));

  const active = businesses_list.filter((b) => b.status === "active");
  const monthly: OverviewMonth[] = months.map((month) => ({
    month,
    billed: input.shopMonths.filter((r) => r.month === month).reduce((a, r) => a + r.billed, 0),
    orders: input.shopMonths.filter((r) => r.month === month).reduce((a, r) => a + r.orders, 0),
    collected: input.paymentMonths.filter((r) => r.month === month).reduce((a, r) => a + r.collected, 0),
  }));
  const cur = monthly[monthly.length - 1];

  const totalOrders = store_stats.reduce((a, s) => a + s.orders, 0);
  const totalBilled = store_stats.reduce((a, s) => a + s.billed, 0);
  const totalPending = store_stats.reduce((a, s) => a + s.pending, 0);

  return {
    businesses: {
      total: orgs.length,
      active: active.length,
      expired: orgs.length - active.length,
      expiring_soon: active.filter((b) => b.days_left <= EXPIRING_SOON_DAYS).length,
      new_this_month: orgs.filter((o) => o.created_at && istMonthKey(new Date(o.created_at)) === thisMonth).length,
    },
    stores: {
      total: stores.length,
      whatsapp_enabled: stores.filter((s) => s.whatsapp_enabled).length,
      without_orders: store_stats.filter((s) => s.orders === 0).length,
    },
    subscription: {
      mrr: Math.round(mrr),
      arr: Math.round(mrr * 12),
      unpriced,
      by_plan: [...byPlan.values()].map((r) => ({ ...r, mrr: Math.round(r.mrr) })).sort((a, b) => b.mrr - a.mrr || b.businesses - a.businesses),
    },
    orders: {
      total: totalOrders,
      billed: totalBilled,
      collected: totalBilled - totalPending,
      pending: totalPending,
      avg_order_value: totalOrders ? Math.round(totalBilled / totalOrders) : 0,
      today_orders: input.today.orders,
      today_billed: input.today.billed,
      today_collected: input.today.collected,
      month_orders: cur.orders,
      month_billed: cur.billed,
      month_collected: cur.collected,
      last_month_billed: monthly.find((m) => m.month === lastMonth)?.billed ?? 0,
    },
    monthly,
    businesses_list,
    store_stats,
  };
}

/** Builds the overview from raw order and payment records (demo mode, where everything is in memory). */
export function overviewFromRecords(args: {
  now: Date;
  orgs: OverviewInput["orgs"];
  stores: OverviewInput["stores"];
  plans: OverviewInput["plans"];
  orders: { shop_id: string; total_amount: number; balance_amount: number; created_at: string }[];
  payments: { shop_id: string; amount: number; created_at: string }[];
}): AdminOverview {
  const { now, orders, payments } = args;
  const since = istWindowStart(now).toISOString();
  const dayStart = istStartOfToday(now).toISOString();

  const totals = new Map<string, OverviewInput["shopTotals"][number]>();
  const shopMonths = new Map<string, OverviewInput["shopMonths"][number]>();
  const today = { orders: 0, billed: 0, collected: 0 };
  for (const o of orders) {
    const t = totals.get(o.shop_id) ?? { shop_id: o.shop_id, orders: 0, billed: 0, pending: 0, last_order_at: null };
    t.orders++;
    t.billed += o.total_amount;
    t.pending += o.balance_amount;
    if (!t.last_order_at || o.created_at > t.last_order_at) t.last_order_at = o.created_at;
    totals.set(o.shop_id, t);
    if (o.created_at >= since) {
      const month = istMonthKey(new Date(o.created_at));
      const k = `${o.shop_id}|${month}`;
      const m = shopMonths.get(k) ?? { shop_id: o.shop_id, month, orders: 0, billed: 0 };
      m.orders++;
      m.billed += o.total_amount;
      shopMonths.set(k, m);
    }
    if (o.created_at >= dayStart) { today.orders++; today.billed += o.total_amount; }
  }
  const paymentMonths = new Map<string, number>();
  for (const p of payments) {
    if (p.created_at >= since) {
      const month = istMonthKey(new Date(p.created_at));
      paymentMonths.set(month, (paymentMonths.get(month) ?? 0) + p.amount);
    }
    if (p.created_at >= dayStart) today.collected += p.amount;
  }

  return computeOverview({
    now,
    orgs: args.orgs,
    stores: args.stores,
    plans: args.plans,
    shopTotals: [...totals.values()],
    shopMonths: [...shopMonths.values()],
    paymentMonths: [...paymentMonths.entries()].map(([month, collected]) => ({ month, collected })),
    today,
  });
}
