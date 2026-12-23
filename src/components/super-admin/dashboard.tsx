"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Building2, CalendarClock, Clock, IndianRupee, Lock, Store, TrendingUp, Unlock, Wallet,
} from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Card, EmptyState, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import { EXPIRING_SOON_DAYS, type AdminOverview, type OverviewBusiness, type OverviewMonth } from "@/lib/admin-overview";
import { formatCurrency } from "@/lib/utils";

/** Super Admin home: subscription income, order revenue across every business, and who needs attention. */
export function SuperAdminDashboard() {
  const { repo } = useApp();
  const { t } = useLanguage();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    repo.adminOverview().then(
      (o) => live && setData(o),
      (e) => live && setError(e instanceof Error ? e.message : "error"),
    );
    return () => { live = false; };
  }, [repo]);

  if (error) return <Card><EmptyState icon={<AlertTriangle className="w-8 h-8" />} title={t("common.error")} description={error} /></Card>;
  if (!data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  const { businesses: b, orders: o, subscription: sub } = data;
  const change = o.last_month_billed > 0 ? Math.round(((o.month_billed - o.last_month_billed) / o.last_month_billed) * 100) : null;
  const attention = data.businesses_list
    .filter((x) => x.status === "expired" || x.days_left <= EXPIRING_SOON_DAYS)
    .sort((x, y) => x.days_left - y.days_left)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Revenue */}
      <section aria-labelledby="sa-revenue">
        <h2 id="sa-revenue" className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">{t("admin.revenue")}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label={t("admin.mrr")} value={formatCurrency(sub.mrr)} hint={`${formatCurrency(sub.arr)} ${t("admin.perYear")}`} icon={<IndianRupee className="w-5 h-5" />} tone="emerald" href="/super-admin/plans" />
          <StatCard
            label={t("admin.monthBilled")}
            value={formatCurrency(o.month_billed)}
            hint={change === null ? `${o.month_orders} ${t("admin.ordersLbl").toLowerCase()}` : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change)}% ${t("admin.vsLastMonth")}`}
            icon={<TrendingUp className="w-5 h-5" />}
          />
          <StatCard label={t("admin.monthCollected")} value={formatCurrency(o.month_collected)} hint={`${t("admin.today")}: ${formatCurrency(o.today_collected)}`} icon={<Wallet className="w-5 h-5" />} tone="violet" />
          <StatCard label={t("admin.pendingDues")} value={formatCurrency(o.pending)} hint={t("admin.allBusinessesHint")} icon={<Clock className="w-5 h-5" />} tone="amber" />
        </div>
      </section>

      {/* Businesses & shops */}
      <section aria-labelledby="sa-biz">
        <h2 id="sa-biz" className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">{t("admin.businessesLbl")}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
          <StatCard label={t("admin.totalOrgs")} value={b.total} hint={b.new_this_month ? `+${b.new_this_month} ${t("admin.thisMonth").toLowerCase()}` : undefined} icon={<Building2 className="w-5 h-5" />} href="/super-admin/businesses" />
          <StatCard label={t("admin.active")} value={b.active} icon={<Unlock className="w-5 h-5" />} tone="emerald" />
          <StatCard label={t("admin.expired")} value={b.expired} icon={<Lock className="w-5 h-5" />} tone="red" />
          <StatCard label={t("admin.expiringSoon")} value={b.expiring_soon} hint={t("admin.withinDays").replace("{n}", String(EXPIRING_SOON_DAYS))} icon={<CalendarClock className="w-5 h-5" />} tone="amber" />
          <StatCard label={t("admin.totalStores")} value={data.stores.total} hint={`${data.stores.without_orders} ${t("admin.noOrdersShort")}`} icon={<Store className="w-5 h-5" />} tone="violet" href="/super-admin/stores" />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
            <h2 className="font-semibold text-slate-900">{t("admin.monthlyTitle")}</h2>
            {change !== null && (
              <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${change >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                {change >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                {Math.abs(change)}% {t("admin.vsLastMonth")}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-4">{t("admin.monthlySub")}</p>
          <MonthlyBars months={data.monthly} />
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-semibold text-slate-900">{t("admin.byPlan")}</h2>
              <Link href="/super-admin/plans" className="text-xs font-medium text-primary hover:text-primary-dark">{t("admin.tabPlans")}</Link>
            </div>
            {sub.by_plan.length === 0 ? <p className="text-sm text-slate-400">—</p> : (
              <ul className="divide-y divide-slate-100">
                {sub.by_plan.map((p) => (
                  <li key={p.plan} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 capitalize truncate">{p.plan}</p>
                      <p className="text-xs text-slate-500">
                        {p.active}/{p.businesses} {t("admin.active").toLowerCase()} · {p.price === null ? t("admin.noPrice") : `${formatCurrency(p.price)}/${p.duration_days}d`}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(p.mrr)}</span>
                  </li>
                ))}
              </ul>
            )}
            {sub.unpriced > 0 && (
              <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {t("admin.unpricedHint").replace("{n}", String(sub.unpriced))}
              </p>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-semibold text-slate-900">{t("admin.attention")}</h2>
              <Link href="/super-admin/businesses" className="text-xs font-medium text-primary hover:text-primary-dark">{t("admin.manage")}</Link>
            </div>
            {attention.length === 0 ? <p className="text-sm text-slate-500">{t("admin.allGood")}</p> : (
              <ul className="space-y-2">
                {attention.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-slate-800">{x.name}</span>
                    <ValidityBadge b={x} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* All-time totals */}
      <Card className="p-5">
        <h2 className="font-semibold text-slate-900 mb-3">{t("admin.allTime")}</h2>
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <Total label={t("admin.ordersLbl")} value={o.total.toLocaleString("en-IN")} />
          <Total label={t("admin.billed")} value={formatCurrency(o.billed)} />
          <Total label={t("admin.collected")} value={formatCurrency(o.collected)} />
          <Total label={t("admin.pending")} value={formatCurrency(o.pending)} />
          <Total label={t("admin.avgOrder")} value={formatCurrency(o.avg_order_value)} />
        </dl>
        <p className="text-xs text-slate-500 mt-3">
          {t("admin.today")}: {o.today_orders} {t("admin.ordersLbl").toLowerCase()} · {formatCurrency(o.today_billed)}
        </p>
      </Card>

      <BusinessTable rows={data.businesses_list} />
    </div>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="text-lg font-bold text-slate-900 tabular-nums truncate">{value}</dd>
    </div>
  );
}

function ValidityBadge({ b }: { b: OverviewBusiness }) {
  const { t } = useLanguage();
  if (b.status === "expired") return <StatusBadge status="expired" label={t("admin.expired")} />;
  if (b.days_left <= EXPIRING_SOON_DAYS) return <StatusBadge status="Partial" label={t("admin.daysLeft").replace("{n}", String(b.days_left))} />;
  return <StatusBadge status="active" label={t("admin.active")} />;
}

/* ---------- monthly bar chart: one series (order value), the rest in the tooltip ---------- */

function MonthlyBars({ months }: { months: OverviewMonth[] }) {
  const { t, locale } = useLanguage();
  const fmt = new Intl.DateTimeFormat(`${locale}-IN`, { month: "short", timeZone: "UTC" });
  const label = (m: string) => fmt.format(new Date(`${m}-01T00:00:00Z`));
  const top = niceMax(Math.max(0, ...months.map((m) => m.billed)));
  const empty = months.every((m) => m.billed === 0 && m.collected === 0);

  if (empty) return <p className="h-48 grid place-items-center text-sm text-slate-400">{t("admin.noOrdersYet")}</p>;

  return (
    <>
      {/* pt-5 leaves room for the label above the tallest bar; the bottom 1.5rem holds the month names */}
      <div className="h-56 pt-5">
        <div className="relative h-full pl-12">
          {/* recessive grid with three labelled lines */}
          {[1, 0.5, 0].map((f) => (
            <div key={f} className="absolute left-12 right-0 border-t border-slate-100" style={{ bottom: `calc(1.5rem + (100% - 1.5rem) * ${f})` }}>
              <span className="absolute -left-12 -translate-y-1/2 w-10 text-right text-[11px] text-slate-500 tabular-nums">{shortInr(top * f)}</span>
            </div>
          ))}
          <div className="absolute inset-0 left-12 flex gap-2 sm:gap-4" role="img" aria-label={t("admin.monthlyTitle")}>
            {months.map((m, i) => {
              const last = i === months.length - 1;
              const h = top ? (m.billed / top) * 100 : 0;
              return (
                <div key={m.month} tabIndex={0} className="group flex-1 h-full flex flex-col outline-none" aria-label={`${label(m.month)}: ${formatCurrency(m.billed)}`}>
                  <div className="relative flex-1 flex justify-center">
                    {m.billed > 0 && (
                      <div
                        className={`absolute bottom-0 w-full max-w-12 rounded-t-[4px] transition-colors ${last ? "bg-primary" : "bg-primary/60"} group-hover:bg-primary group-focus-visible:bg-primary`}
                        style={{ height: `${Math.max(1.5, h)}%` }}
                      />
                    )}
                    {last && m.billed > 0 && (
                      <span className="absolute mb-1 text-[11px] font-semibold text-slate-700 tabular-nums whitespace-nowrap" style={{ bottom: `${h}%` }}>{shortInr(m.billed)}</span>
                    )}
                    {/* tooltip */}
                    <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -translate-y-full z-10 hidden group-hover:block group-focus-visible:block rounded-lg bg-zinc-900 border border-white/10 text-white text-xs px-3 py-2 shadow-lg whitespace-nowrap">
                      <p className="font-semibold mb-1">{label(m.month)} {m.month.slice(0, 4)}</p>
                      <p>{t("admin.billed")}: <span className="tabular-nums font-semibold">{formatCurrency(m.billed)}</span></p>
                      <p>{t("admin.collected")}: <span className="tabular-nums">{formatCurrency(m.collected)}</span></p>
                      <p>{t("admin.ordersLbl")}: <span className="tabular-nums">{m.orders}</span></p>
                    </div>
                  </div>
                  <span className="h-6 pt-1.5 text-center text-[11px] text-slate-500">{label(m.month)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {/* table view of the same numbers */}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-700">{t("admin.showTable")}</summary>
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-3 font-medium">{t("admin.month")}</th><th className="py-1 pr-3 font-medium text-right">{t("admin.ordersLbl")}</th><th className="py-1 pr-3 font-medium text-right">{t("admin.billed")}</th><th className="py-1 font-medium text-right">{t("admin.collected")}</th></tr></thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month} className="border-t border-slate-100 tabular-nums">
                  <td className="py-1 pr-3">{label(m.month)} {m.month.slice(0, 4)}</td>
                  <td className="py-1 pr-3 text-right">{m.orders}</td>
                  <td className="py-1 pr-3 text-right">{formatCurrency(m.billed)}</td>
                  <td className="py-1 text-right">{formatCurrency(m.collected)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function niceMax(v: number): number {
  if (v <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** ₹1.2L / ₹45k style, for axis and bar labels. */
function shortInr(v: number): string {
  if (v >= 1e7) return `₹${+(v / 1e7).toFixed(1)}Cr`;
  if (v >= 1e5) return `₹${+(v / 1e5).toFixed(1)}L`;
  if (v >= 1e3) return `₹${+(v / 1e3).toFixed(1)}k`;
  return `₹${Math.round(v)}`;
}

/* ---------- every business, with its numbers ---------- */

function BusinessTable({ rows }: { rows: OverviewBusiness[] }) {
  const { t } = useLanguage();
  const sum = (f: (r: OverviewBusiness) => number) => rows.reduce((a, r) => a + f(r), 0);
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—");

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-5 pt-5 pb-3">
        <h2 className="font-semibold text-slate-900">{t("admin.allBusinessesTitle")}</h2>
        <Link href="/super-admin/businesses" className="text-xs font-medium text-primary hover:text-primary-dark">{t("admin.manage")}</Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={<Building2 className="w-8 h-8" />} title={t("admin.noOrgs")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-5 py-2.5">{t("admin.business")}</th>
                <th className="text-left font-medium px-3 py-2.5">{t("admin.status")}</th>
                <th className="text-right font-medium px-3 py-2.5">{t("admin.mrrShort")}</th>
                <th className="text-right font-medium px-3 py-2.5">{t("nav.shops")}</th>
                <th className="text-right font-medium px-3 py-2.5">{t("admin.ordersLbl")}</th>
                <th className="text-right font-medium px-3 py-2.5">{t("admin.billed")}</th>
                <th className="text-right font-medium px-3 py-2.5">{t("admin.collected")}</th>
                <th className="text-right font-medium px-3 py-2.5">{t("admin.pending")}</th>
                <th className="text-right font-medium px-3 py-2.5">{t("admin.thisMonth")}</th>
                <th className="text-right font-medium px-5 py-2.5">{t("admin.lastOrder")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{r.name}</p>
                    <p className="text-xs text-slate-500 capitalize">{r.plan} · {t("admin.validTill")} {r.valid_till}</p>
                  </td>
                  <td className="px-3 py-3"><ValidityBadge b={r} /></td>
                  <td className="px-3 py-3 text-right">{formatCurrency(r.mrr)}</td>
                  <td className="px-3 py-3 text-right">{r.stores}</td>
                  <td className="px-3 py-3 text-right">{r.orders}</td>
                  <td className="px-3 py-3 text-right font-semibold text-slate-900">{formatCurrency(r.billed)}</td>
                  <td className="px-3 py-3 text-right">{formatCurrency(r.collected)}</td>
                  <td className={`px-3 py-3 text-right ${r.pending > 0 ? "text-amber-700" : ""}`}>{formatCurrency(r.pending)}</td>
                  <td className="px-3 py-3 text-right">{formatCurrency(r.month_billed)}</td>
                  <td className="px-5 py-3 text-right text-slate-500">{day(r.last_order_at)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 font-semibold text-slate-900 tabular-nums">
              <tr>
                <td className="px-5 py-2.5" colSpan={2}>{t("admin.total")}</td>
                <td className="px-3 py-2.5 text-right">{formatCurrency(sum((r) => r.mrr))}</td>
                <td className="px-3 py-2.5 text-right">{sum((r) => r.stores)}</td>
                <td className="px-3 py-2.5 text-right">{sum((r) => r.orders)}</td>
                <td className="px-3 py-2.5 text-right">{formatCurrency(sum((r) => r.billed))}</td>
                <td className="px-3 py-2.5 text-right">{formatCurrency(sum((r) => r.collected))}</td>
                <td className="px-3 py-2.5 text-right">{formatCurrency(sum((r) => r.pending))}</td>
                <td className="px-3 py-2.5 text-right">{formatCurrency(sum((r) => r.month_billed))}</td>
                <td className="px-5 py-2.5" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}
