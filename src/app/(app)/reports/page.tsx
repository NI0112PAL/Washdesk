"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, BarChart3, IndianRupee, ShoppingBag, Wallet } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Card, CardHeader, EmptyState, PageHeader, Skeleton, StatCard, Tabs } from "@/components/ui";
import { NoAccess } from "@/components/ui/no-access";
import { formatCurrency } from "@/lib/utils";
import type { ReportData } from "@/lib/data/types";
import type { ServiceType } from "@/lib/types/database";

type Range = "today" | "7d" | "30d" | "month";

function rangeDates(r: Range): [Date, Date] {
  const to = new Date();
  to.setHours(24, 0, 0, 0);
  const from = new Date(to);
  if (r === "today") from.setDate(from.getDate() - 1);
  else if (r === "7d") from.setDate(from.getDate() - 7);
  else if (r === "30d") from.setDate(from.getDate() - 30);
  else { from.setTime(new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()); }
  return [from, to];
}

function Bars({ rows, fmt = formatCurrency }: { rows: { label: string; value: number; sub?: string }[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between text-sm mb-1"><span className="font-medium text-slate-800 truncate pr-2">{r.label}{r.sub && <span className="text-slate-400 font-normal"> · {r.sub}</span>}</span><span className="tabular-nums font-semibold">{fmt(r.value)}</span></div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default function ReportsPage() {
  const { repo, scopeStoreIds, can, stores } = useApp();
  const { t, tItem, tServiceType } = useLanguage();
  const [range, setRange] = useState<Range>("7d");
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  const reportStores = useMemo(() => scopeStoreIds.filter((id) => can("reports.view", id)), [scopeStoreIds, can]);

  useEffect(() => {
    if (reportStores.length === 0) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null);
    const [from, to] = rangeDates(range);
    repo.getReport(reportStores, from, to).then((d) => !cancelled && setData(d)).catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, [repo, reportStores, range]);

  if (!can("reports.view")) return <NoAccess />;

  return (
    <>
      <PageHeader title={t("nav.reports")} subtitle={t("rep.subtitle")} actions={
        <Tabs activeTab={range} onChange={(v) => setRange(v as Range)} tabs={[{ value: "today", label: t("rep.today") }, { value: "7d", label: t("rep.7d") }, { value: "30d", label: t("rep.30d") }, { value: "month", label: t("rep.month") }]} />
      } />
      {error && <div className="mb-4 flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3"><AlertCircle className="w-4 h-4" /> {error}</div>}

      {!data ? (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <StatCard label={t("rep.collected")} value={formatCurrency(data.collected)} icon={<Wallet className="w-5 h-5" />} tone="emerald" />
            <StatCard label={t("rep.ordersValue")} value={formatCurrency(data.orders_value)} icon={<IndianRupee className="w-5 h-5" />} />
            <StatCard label={t("rep.orders")} value={data.orders_count} icon={<ShoppingBag className="w-5 h-5" />} tone="violet" />
            <StatCard label={t("dash.duesOutstanding")} value={formatCurrency(data.dues_total)} icon={<AlertCircle className="w-5 h-5" />} tone="red" />
          </div>

          {data.orders_count === 0 && data.collected === 0 ? (
            <Card><EmptyState icon={<BarChart3 className="w-8 h-8" />} title={t("rep.empty")} /></Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader title={t("rep.byDay")} />
                <div className="p-5">
                  {data.by_day.length === 0 ? <p className="text-sm text-slate-400">—</p> : (
                    <div className="flex items-end gap-1.5 h-40" role="img" aria-label={t("rep.byDay")}>
                      {(() => {
                        const max = Math.max(1, ...data.by_day.map((d) => d.collected));
                        return data.by_day.map((d) => (
                          <div key={d.day} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full group">
                            <span className="text-[10px] text-slate-500 opacity-0 group-hover:opacity-100 tabular-nums">{formatCurrency(d.collected)}</span>
                            <div className="w-full rounded-t-md bg-primary/80 group-hover:bg-primary transition-colors" style={{ height: `${Math.max(4, (d.collected / max) * 100)}%` }} />
                            <span className="text-[10px] text-slate-400 mt-1">{d.day.slice(5)}</span>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title={t("rep.byService")} />
                <div className="p-5"><Bars rows={data.by_service.map((s) => ({ label: tServiceType(s.service_type as ServiceType), value: s.amount, sub: `${s.qty} pcs` }))} /></div>
              </Card>

              {stores.length > 1 && (
                <Card className="lg:col-span-2 overflow-x-auto">
                  <CardHeader title={t("rep.byStore")} />
                  <table className="w-full text-sm min-w-[560px]">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
                      <th className="text-left px-5 py-2.5 font-semibold">{t("pos.store")}</th>
                      <th className="text-right px-3 py-2.5 font-semibold">{t("rep.orders")}</th>
                      <th className="text-right px-3 py-2.5 font-semibold">{t("rep.ordersValue")}</th>
                      <th className="text-right px-3 py-2.5 font-semibold">{t("rep.collected")}</th>
                      <th className="text-right px-5 py-2.5 font-semibold">{t("dash.duesOutstanding")}</th>
                    </tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.by_store.map((s) => (
                        <tr key={s.shop_id}><td className="px-5 py-3 font-medium">{s.name}</td><td className="px-3 py-3 text-right tabular-nums">{s.orders_count}</td><td className="px-3 py-3 text-right tabular-nums">{formatCurrency(s.orders_value)}</td><td className="px-3 py-3 text-right tabular-nums text-emerald-700 font-semibold">{formatCurrency(s.collected)}</td><td className="px-5 py-3 text-right tabular-nums text-red-600">{formatCurrency(s.dues)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              )}

              <Card className="lg:col-span-2">
                <CardHeader title={t("rep.topItems")} />
                <div className="p-5"><Bars rows={data.top_items.map((s) => ({ label: tItem(s.item_name), value: s.amount, sub: `${s.qty} pcs` }))} /></div>
              </Card>
            </div>
          )}
        </div>
      )}
    </>
  );
}
