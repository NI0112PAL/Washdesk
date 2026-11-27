"use client";

import React, { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, Spinner } from "@/components/ui";
import { formatCurrency } from "@/lib/utils";
import { getDemoOrders } from "@/lib/demo-data";
import {
  ShoppingBag,
  Clock,
  CheckCircle2,
  IndianRupee,
  Search,
  ArrowRight,
} from "lucide-react";
import Link from "next/link";
import type { Order } from "@/lib/types/database";

interface DashStats {
  todayOrders: number;
  deliveryQueue: number;
  activeBacklogs: number;
  todayCollections: number;
}

export default function DashboardPage() {
  const { shop, demoMode } = useApp();
  const { t, tStatus } = useLanguage();
  const [stats, setStats] = useState<DashStats>({
    todayOrders: 0,
    deliveryQueue: 0,
    activeBacklogs: 0,
    todayCollections: 0,
  });
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (!shop) return;
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, demoMode]);

  async function loadDashboard() {
    if (!shop) return;

    if (demoMode) {
      const demoOrders = getDemoOrders();
      setStats({
        todayOrders: demoOrders.length,
        deliveryQueue: demoOrders.filter((o) => o.order_status === "Ready").length,
        activeBacklogs: demoOrders.filter((o) =>
          ["Received", "Processing"].includes(o.order_status)
        ).length,
        todayCollections: demoOrders.reduce((s, o) => s + o.advance_paid, 0),
      });
      setRecentOrders(demoOrders);
      setLoading(false);
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [ordersRes, readyRes, backlogRes, collectionsRes, recentRes] =
      await Promise.all([
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("shop_id", shop.id)
          .gte("created_at", today.toISOString()),
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("shop_id", shop.id)
          .eq("order_status", "Ready"),
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("shop_id", shop.id)
          .in("order_status", ["Received", "Processing"]),
        supabase
          .from("orders")
          .select("advance_paid")
          .eq("shop_id", shop.id)
          .gte("created_at", today.toISOString()),
        supabase
          .from("orders")
          .select("*, customer:customers(*)")
          .eq("shop_id", shop.id)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

    const collectionRows = (collectionsRes.data ?? []) as Array<{ advance_paid: number }>;
    const totalCollections = collectionRows.reduce(
      (sum, o) => sum + Number(o.advance_paid || 0),
      0
    );

    setStats({
      todayOrders: ordersRes.count ?? 0,
      deliveryQueue: readyRes.count ?? 0,
      activeBacklogs: backlogRes.count ?? 0,
      todayCollections: totalCollections,
    });

    setRecentOrders((recentRes.data as Order[]) || []);
    setLoading(false);
  }

  async function handleSearch(query: string) {
    setSearchQuery(query);
    if (!shop || query.length < 3) {
      setSearchResults([]);
      return;
    }

    if (demoMode) {
      const q = query.toLowerCase();
      setSearchResults(
        getDemoOrders().filter(
          (o) =>
            String(o.order_number).includes(q) ||
            o.customer?.phone.includes(q) ||
            o.customer?.name.toLowerCase().includes(q)
        )
      );
      return;
    }

    const isNumeric = /^\d+$/.test(query);
    let results: Order[] = [];

    if (isNumeric && query.length >= 4) {
      const { data } = await supabase
        .from("orders")
        .select("*, customer:customers(*)")
        .eq("shop_id", shop.id)
        .eq("order_number", parseInt(query))
        .limit(20);
      results = (data as Order[]) || [];
    } else if (isNumeric) {
      const { data: customers } = await supabase
        .from("customers")
        .select("id")
        .eq("shop_id", shop.id)
        .ilike("phone", `%${query}%`);

      const custRows = (customers ?? []) as Array<{ id: string }>;
      if (custRows.length) {
        const ids = custRows.map((c) => c.id);
        const { data } = await supabase
          .from("orders")
          .select("*, customer:customers(*)")
          .eq("shop_id", shop.id)
          .in("customer_id", ids)
          .order("created_at", { ascending: false })
          .limit(20);
        results = (data as Order[]) || [];
      }
    } else {
      const { data: customers } = await supabase
        .from("customers")
        .select("id")
        .eq("shop_id", shop.id)
        .ilike("name", `%${query}%`);

      const custRows = (customers ?? []) as Array<{ id: string }>;
      if (custRows.length) {
        const ids = custRows.map((c) => c.id);
        const { data } = await supabase
          .from("orders")
          .select("*, customer:customers(*)")
          .eq("shop_id", shop.id)
          .in("customer_id", ids)
          .order("created_at", { ascending: false })
          .limit(20);
        results = (data as Order[]) || [];
      }
    }

    setSearchResults(results);
  }

  const statCards = [
    {
      title: t("dash.ordersToday"),
      value: stats.todayOrders,
      icon: ShoppingBag,
      color: "bg-primary/10 text-primary",
    },
    {
      title: t("dash.deliveryQueue"),
      value: stats.deliveryQueue,
      icon: Clock,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      title: t("dash.activeBacklogs"),
      value: stats.activeBacklogs,
      icon: CheckCircle2,
      color: "bg-amber-50 text-amber-600",
    },
    {
      title: t("dash.collections"),
      value: formatCurrency(stats.todayCollections),
      icon: IndianRupee,
      color: "bg-violet-50 text-violet-600",
    },
  ];

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-20">
          <Spinner className="w-8 h-8" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy">{t("dash.title")}</h1>
            <p className="text-sm text-slate-500">
              {t("dash.subtitle")}
            </p>
          </div>
          <Link href="/orders/new">
            <button className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary-dark transition-colors shadow-sm cursor-pointer">
              {t("dash.newOrder")} <ArrowRight className="w-4 h-4" />
            </button>
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((stat) => (
            <Card key={stat.title} className="card-hover">
              <CardContent className="py-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                      {stat.title}
                    </p>
                    <p className="text-2xl font-bold text-navy">
                      {stat.value}
                    </p>
                  </div>
                  <div className={`p-2.5 rounded-xl ${stat.color}`}>
                    <stat.icon className="w-5 h-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Search */}
        <Card>
          <CardContent className="py-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder={t("dash.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </div>
            {searchResults.length > 0 && (
              <div className="mt-3 divide-y divide-slate-100 max-h-64 overflow-y-auto custom-scrollbar">
                {searchResults.map((order) => (
                  <Link
                    key={order.id}
                    href={`/orders/${order.id}`}
                    className="flex items-center justify-between py-3 px-2 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <div>
                      <span className="font-semibold text-navy text-sm">
                        WD-{order.order_number}
                      </span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-sm text-slate-500">
                        {order.customer?.name || "—"} ({order.customer?.phone})
                      </span>
                    </div>
                    <span
                      className={`text-xs font-medium px-2 py-1 rounded-full ${
                        order.order_status === "Ready"
                          ? "bg-emerald-50 text-emerald-700"
                          : order.order_status === "Processing"
                          ? "bg-amber-50 text-amber-700"
                          : order.order_status === "Delivered"
                          ? "bg-slate-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {tStatus(order.order_status)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Orders */}
        <Card>
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-navy">{t("dash.recentOrders")}</h2>
            <Link
              href="/orders"
              className="text-sm text-primary hover:text-primary-dark transition-colors"
            >
              {t("dash.viewAll")}
            </Link>
          </div>
          <div className="divide-y divide-slate-50">
            {recentOrders.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                {t("dash.noOrders")}
              </div>
            ) : (
              recentOrders.map((order) => (
                <Link
                  key={order.id}
                  href={`/orders/${order.id}`}
                  className="flex items-center justify-between px-6 py-4 hover:bg-slate-50/50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <ShoppingBag className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-navy">
                        WD-{order.order_number}
                      </p>
                      <p className="text-xs text-slate-500">
                        {order.customer?.name} · {order.items?.length || 0} {t("common.items")}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-navy">
                      {formatCurrency(order.total_amount)}
                    </p>
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        order.order_status === "Ready"
                          ? "bg-emerald-50 text-emerald-700"
                          : order.order_status === "Processing"
                          ? "bg-amber-50 text-amber-700"
                          : order.order_status === "Delivered"
                          ? "bg-slate-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {tStatus(order.order_status)}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
