"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Package, PlusCircle, Search, X } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Button, Card, EmptyState, PageHeader, Select, Skeleton, StatusBadge, Tabs } from "@/components/ui";
import { OrderActions } from "@/components/orders/order-actions";
import { DeliveryTime, PickDropTag, StoreTag } from "@/components/orders/bits";
import { cn, formatCurrency, formatDate, generateOrderDisplay } from "@/lib/utils";
import type { OrderPage } from "@/lib/data/types";
import type { OrderStatus, PaymentStatus } from "@/lib/types/database";

const PAGE = 20;
const STATUS_TABS: (OrderStatus | "all")[] = ["all", "Received", "Processing", "Ready", "Delivered"];

function OrdersInner() {
  const { repo, scopeStoreIds, can, locked } = useApp();
  const { t, tStatus } = useLanguage();
  const router = useRouter();
  const sp = useSearchParams();

  const status = (sp.get("status") as OrderStatus | "all") || "all";
  const pay = (sp.get("pay") as PaymentStatus | "due" | "all") || "all";
  const overdue = sp.get("overdue") === "1";
  const q = sp.get("q") ?? "";
  const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);

  const [search, setSearch] = useState(q);
  const [data, setData] = useState<OrderPage | null>(null);
  const [loading, setLoading] = useState(true);

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString());
      Object.entries(patch).forEach(([k, v]) => (v === null || v === "" || v === "all" ? next.delete(k) : next.set(k, v)));
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `/orders?${qs}` : "/orders", { scroll: false });
    },
    [router, sp]
  );

  // debounce typing into the URL
  useEffect(() => {
    if (search === q) return;
    const id = setTimeout(() => setParams({ q: search.trim() }), 300);
    return () => clearTimeout(id);
  }, [search, q, setParams]);

  const load = useCallback(async () => {
    if (scopeStoreIds.length === 0) return;
    try {
      const res = await repo.listOrders({ storeIds: scopeStoreIds, status, payment: pay, overdueOnly: overdue, search: q, limit: PAGE, offset: (page - 1) * PAGE });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [repo, scopeStoreIds, status, pay, overdue, q, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    void load();
  }, [load]);

  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const hasFilters = status !== "all" || pay !== "all" || overdue || q;

  return (
    <>
      <PageHeader
        title={t("orders.title")}
        subtitle={t("orders.subtitle")}
        actions={can("orders.create") && !locked ? <Link href="/orders/new"><Button><PlusCircle className="w-4 h-4" /> {t("dash.newOrder")}</Button></Link> : undefined}
      />

      <div className="space-y-3 mb-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("dash.searchPlaceholder")}
              aria-label={t("dash.searchPlaceholder")}
              className="w-full h-11 pl-10 pr-9 truncate bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            {search && (
              <button onClick={() => { setSearch(""); setParams({ q: null }); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Clear">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex gap-3">
            <Select
              aria-label={t("orders.paymentFilter")}
              value={pay}
              onChange={(e) => setParams({ pay: e.target.value })}
              wrapperClassName="flex-1 lg:flex-none lg:w-48"
              options={[
                { value: "all", label: t("orders.allPayments") },
                { value: "due", label: t("orders.hasDue") },
                { value: "Unpaid", label: tStatus("Unpaid") },
                { value: "Partial", label: tStatus("Partial") },
                { value: "Paid", label: tStatus("Paid") },
              ]}
            />
            <button
              onClick={() => setParams({ overdue: overdue ? null : "1" })}
              aria-pressed={overdue}
              className={cn("h-11 px-4 rounded-xl border text-sm font-medium cursor-pointer whitespace-nowrap", overdue ? "border-red-300 bg-red-50 text-red-700" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50")}
            >
              {t("orders.overdue")}
            </button>
          </div>
        </div>
        <Tabs
          tabs={STATUS_TABS.map((s) => ({ value: s, label: tStatus(s === "all" ? "all" : s), count: data?.counts[s] }))}
          activeTab={status}
          onChange={(v) => setParams({ status: v })}
        />
      </div>

      {loading && !data ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : !data || data.orders.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Package className="w-8 h-8" />}
            title={hasFilters ? t("orders.noMatch") : t("orders.noOrders")}
            description={hasFilters ? t("orders.noMatchDesc") : t("orders.noOrdersDesc")}
            action={hasFilters ? <Button variant="outline" onClick={() => { setSearch(""); router.replace("/orders"); }}>{t("orders.clearFilters")}</Button> : can("orders.create") ? <Link href="/orders/new"><Button>{t("orders.createOrder")}</Button></Link> : undefined}
          />
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className={cn("hidden md:block overflow-hidden transition-opacity", loading && "opacity-60")}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">{t("orders.order")}</th>
                  <th className="text-left font-semibold px-3 py-3">{t("common.customer")}</th>
                  <th className="text-right font-semibold px-3 py-3">{t("common.total")}</th>
                  <th className="text-left font-semibold px-3 py-3">{t("common.delivery")}</th>
                  <th className="text-left font-semibold px-3 py-3">{t("common.status")}</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/60 align-middle">
                    <td className="px-5 py-3">
                      <Link href={`/orders/${o.id}`} className="font-semibold text-slate-900 hover:text-primary flex items-center gap-1.5">
                        {generateOrderDisplay(o.order_number)} <StoreTag storeId={o.shop_id} />
                      </Link>
                      <p className="text-xs text-slate-400">{formatDate(o.created_at)} · {o.items.reduce((a, i) => a + i.qty, 0)} {t("common.items")}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-800">{o.customer?.name}</p>
                      <p className="text-xs text-slate-500">{o.customer?.phone}</p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      <p className="font-semibold">{formatCurrency(o.total_amount)}</p>
                      {o.balance_amount > 0 && <p className="text-xs text-red-600">{t("common.due")} {formatCurrency(o.balance_amount)}</p>}
                    </td>
                    <td className="px-3 py-3"><DeliveryTime order={o} /></td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1"><StatusBadge status={o.order_status} /><StatusBadge status={o.payment_status} /><PickDropTag order={o} /></div>
                    </td>
                    <td className="px-5 py-3"><div className="flex justify-end"><OrderActions order={o} onChanged={load} className="flex-nowrap whitespace-nowrap" /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Mobile cards */}
          <div className={cn("md:hidden space-y-3 transition-opacity", loading && "opacity-60")}>
            {data.orders.map((o) => (
              <Card key={o.id} className="p-4 space-y-3">
                <Link href={`/orders/${o.id}`} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">{generateOrderDisplay(o.order_number)} <StoreTag storeId={o.shop_id} /></p>
                    <p className="text-sm text-slate-600 truncate">{o.customer?.name} · {o.customer?.phone}</p>
                    <DeliveryTime order={o} />
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold tabular-nums">{formatCurrency(o.total_amount)}</p>
                    {o.balance_amount > 0 && <p className="text-xs text-red-600 tabular-nums">{t("common.due")} {formatCurrency(o.balance_amount)}</p>}
                  </div>
                </Link>
                <div className="flex flex-wrap items-center gap-1.5"><StatusBadge status={o.order_status} /><StatusBadge status={o.payment_status} /><PickDropTag order={o} /></div>
                <div className="pt-3 border-t border-slate-100"><OrderActions order={o} onChanged={load} /></div>
              </Card>
            ))}
          </div>

          {pages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-slate-500">{t("common.page")} {page} / {pages} · {total} {t("orders.title").toLowerCase()}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}><ChevronLeft className="w-4 h-4" /></Button>
                <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) })}><ChevronRight className="w-4 h-4" /></Button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
      <OrdersInner />
    </Suspense>
  );
}
