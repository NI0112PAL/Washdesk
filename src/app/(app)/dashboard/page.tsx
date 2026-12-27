"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardList, Globe, IndianRupee, PackageCheck, PlusCircle, Search, ShoppingBag, Wallet } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import { OrderActions } from "@/components/orders/order-actions";
import { DeliveryTime, PickDropTag, StoreTag } from "@/components/orders/bits";
import { hasPublicPages } from "@/lib/demo-data";
import { formatCurrency, generateOrderDisplay } from "@/lib/utils";
import type { DashboardStats } from "@/lib/data/types";
import type { Order } from "@/lib/types/database";

function MiniOrder({ order, onChanged, showActions }: { order: Order; onChanged: () => void; showActions?: boolean }) {
  return (
    <div className="px-4 sm:px-5 py-3 hover:bg-slate-50/60">
      <div className="flex items-start gap-3">
        <Link href={`/orders/${order.id}`} className="flex-1 min-w-0 flex items-center gap-3">
          <div className="hidden sm:flex w-10 h-10 rounded-xl bg-primary/10 text-primary items-center justify-center shrink-0"><ShoppingBag className="w-5 h-5" /></div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {generateOrderDisplay(order.order_number)} <StoreTag storeId={order.shop_id} /> <PickDropTag order={order} />
            </p>
            <p className="text-xs text-slate-500 truncate">{order.customer?.name} · {order.customer?.phone}</p>
            <DeliveryTime order={order} />
          </div>
        </Link>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <div className="text-right">
            <p className="text-sm font-semibold text-slate-900 tabular-nums">{formatCurrency(order.total_amount)}</p>
            {order.balance_amount > 0 && <p className="text-xs text-red-600 tabular-nums">{formatCurrency(order.balance_amount)}</p>}
          </div>
          {!showActions && <StatusBadge status={order.order_status} />}
        </div>
      </div>
      {showActions && (
        <div className="mt-2 sm:pl-[52px]">
          <OrderActions order={order} onChanged={onChanged} />
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { repo, demoMode, scopeStoreIds, currentStore, org, can, locked, user } = useApp();
  const { t } = useLanguage();
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [ready, setReady] = useState<Order[]>([]);
  const [overdue, setOverdue] = useState<Order[]>([]);
  const [recent, setRecent] = useState<Order[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (scopeStoreIds.length === 0) return;
    const base = { storeIds: scopeStoreIds, offset: 0 };
    try {
      const [s, r, o, rc] = await Promise.all([
        repo.getDashboard(scopeStoreIds),
        repo.listOrders({ ...base, status: "Ready", limit: 5 }),
        repo.listOrders({ ...base, overdueOnly: true, limit: 5 }),
        repo.listOrders({ ...base, limit: 8 }),
      ]);
      setStats(s);
      setReady(r.orders);
      setOverdue(o.orders);
      setRecent(rc.orders);
    } finally {
      setLoading(false);
    }
  }, [repo, scopeStoreIds]);

  useEffect(() => {
    void load();
  }, [load]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? t("dash.goodMorning") : hour < 17 ? t("dash.goodAfternoon") : t("dash.goodEvening");

  return (
    <>
      <PageHeader
        title={`${greet}${user?.name ? `, ${user.name.split(" ")[0]}` : ""}`}
        subtitle={`${currentStore ? currentStore.name : `${org?.name ?? ""} · ${t("shell.allStores")}`}`}
        actions={
          <>
            {currentStore && hasPublicPages(currentStore.slug, demoMode) && (
              <a href={`/shop/${encodeURIComponent(currentStore.slug)}`} target="_blank" rel="noreferrer">
                <Button size="lg" variant="outline"><Globe className="w-5 h-5" /> <span className="sr-only sm:not-sr-only">{t("share.siteTitle")}</span></Button>
              </a>
            )}
            {can("orders.create") && !locked && (
              <Link href="/orders/new"><Button size="lg"><PlusCircle className="w-5 h-5" /> {t("dash.newOrder")}</Button></Link>
            )}
          </>
        }
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) router.push(`/orders?q=${encodeURIComponent(q.trim())}`);
        }}
        className="relative mb-6"
      >
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("dash.searchPlaceholder")}
          className="w-full h-12 pl-12 pr-4 truncate bg-white border border-slate-200 rounded-2xl text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          aria-label={t("dash.searchPlaceholder")}
        />
      </form>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
        {loading || !stats ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-2xl" />)
        ) : (
          <>
            <StatCard label={t("dash.ordersToday")} value={stats.orders_today} icon={<ShoppingBag className="w-5 h-5" />} href="/orders" />
            <StatCard label={t("dash.deliveryQueue")} value={stats.ready} icon={<PackageCheck className="w-5 h-5" />} tone="emerald" href="/orders?status=Ready" />
            <StatCard label={t("dash.activeBacklogs")} value={stats.in_progress} icon={<ClipboardList className="w-5 h-5" />} tone="amber" href="/orders?status=Processing" />
            <StatCard label={t("dash.overdue")} value={stats.overdue} icon={<AlertTriangle className="w-5 h-5" />} tone={stats.overdue > 0 ? "red" : "primary"} href="/orders?overdue=1" />
            <StatCard label={t("dash.collectedToday")} value={formatCurrency(stats.collected_today)} icon={<Wallet className="w-5 h-5" />} tone="violet" />
            <StatCard label={t("dash.duesOutstanding")} value={formatCurrency(stats.dues_total)} icon={<IndianRupee className="w-5 h-5" />} tone="red" href="/orders?pay=due" />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        <Card>
          <CardHeader title={t("dash.readyForPickup")} icon={<CheckCircle2 className="w-4 h-4" />} action={<Link href="/orders?status=Ready" className="text-sm text-primary font-medium">{t("dash.viewAll")}</Link>} />
          <div className="divide-y divide-slate-100">
            {loading ? <Skeleton className="h-20 m-4" /> : ready.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">{t("dash.nothingReady")}</p> : ready.map((o) => <MiniOrder key={o.id} order={o} onChanged={load} showActions />)}
          </div>
        </Card>
        <Card>
          <CardHeader title={t("dash.overdueTitle")} icon={<AlertTriangle className="w-4 h-4 text-red-500" />} action={<Link href="/orders?overdue=1" className="text-sm text-primary font-medium">{t("dash.viewAll")}</Link>} />
          <div className="divide-y divide-slate-100">
            {loading ? <Skeleton className="h-20 m-4" /> : overdue.length === 0 ? <p className="py-8 text-center text-sm text-emerald-600">{t("dash.noOverdue")}</p> : overdue.map((o) => <MiniOrder key={o.id} order={o} onChanged={load} showActions />)}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("dash.recentOrders")} action={<Link href="/orders" className="text-sm text-primary font-medium inline-flex items-center gap-1">{t("dash.viewAll")} <ArrowRight className="w-3.5 h-3.5" /></Link>} />
        <div className="divide-y divide-slate-100">
          {loading ? <Skeleton className="h-32 m-4" /> : recent.length === 0 ? (
            <EmptyState icon={<ShoppingBag className="w-8 h-8" />} title={t("dash.noOrders")} action={can("orders.create") ? <Link href="/orders/new"><Button>{t("orders.createOrder")}</Button></Link> : undefined} />
          ) : recent.map((o) => <MiniOrder key={o.id} order={o} onChanged={load} />)}
        </div>
      </Card>
    </>
  );
}
