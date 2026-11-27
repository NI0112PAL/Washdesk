"use client";

import React, { useEffect, useState, useCallback } from "react";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  Button,
  Badge,
  Tabs,
  Spinner,
  EmptyState,
  Modal,
  Input,
} from "@/components/ui";
import {
  formatCurrency,
  formatDate,
  generateOrderDisplay,
  getWhatsAppUrl,
  getTrackingUrl,
} from "@/lib/utils";
import { getDemoOrders, updateDemoOrder } from "@/lib/demo-data";
import {
  Printer,
  MessageCircle,
  CheckCircle,
  ArrowRight,
  Banknote,
  Truck,
  Sparkles,
  Package,
} from "lucide-react";
import Link from "next/link";
import type { Order, OrderStatus } from "@/lib/types/database";

const STATUS_TABS: { value: OrderStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "Received", label: "Received" },
  { value: "Processing", label: "Processing" },
  { value: "Ready", label: "Ready" },
  { value: "Delivered", label: "Delivered" },
];

const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  Received: "Processing",
  Processing: "Ready",
  Ready: "Delivered",
};

const statusActionIcon: Record<string, React.ReactNode> = {
  Received: <Sparkles className="w-4 h-4" />,
  Processing: <CheckCircle className="w-4 h-4" />,
  Ready: <Truck className="w-4 h-4" />,
};

const statusActionKey: Record<string, "orders.startWash" | "orders.markReady" | "orders.deliver"> = {
  Received: "orders.startWash",
  Processing: "orders.markReady",
  Ready: "orders.deliver",
};

export default function OrdersPage() {
  const { shop, demoMode } = useApp();
  const { t, tStatus } = useLanguage();
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [payModal, setPayModal] = useState<Order | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const supabase = createClient();

  const loadOrders = useCallback(async () => {
    if (!shop) return;
    if (demoMode) {
      const demoOrders = getDemoOrders();
      const filtered =
        activeTab === "all"
          ? demoOrders
          : demoOrders.filter((o) => o.order_status === activeTab);
      setOrders(filtered);
      setLoading(false);
      return;
    }
    let query = supabase
      .from("orders")
      .select("*, customer:customers(*)")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false });

    if (activeTab !== "all") {
      query = query.eq("order_status", activeTab as OrderStatus);
    }

    const { data } = await query.limit(200);
    setOrders((data as Order[]) || []);
    setLoading(false);
  }, [shop, activeTab, demoMode, supabase]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function updateStatus(order: Order, newStatus: OrderStatus) {
    if (demoMode) {
      const updatedOrder: Order = { ...order, order_status: newStatus };
      updateDemoOrder(updatedOrder);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? updatedOrder : o))
      );
      return;
    }
    await supabase
      .from("orders")
      .update({ order_status: newStatus })
      .eq("id", order.id);

    if (newStatus === "Ready" && shop) {
      try {
        await fetch("/api/notify-whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: order.id,
            shopId: shop.id,
            type: "ready",
          }),
        });
      } catch {
        const trackUrl = getTrackingUrl(shop.slug, order.order_number);
        const msg = `Hi ${order.customer?.name}, aapka Order #${order.order_number} READY hai pickup ke liye! Balance: ₹${order.balance_amount}. Track: ${trackUrl}`;
        window.open(
          getWhatsAppUrl(order.customer?.phone || "", msg),
          "_blank"
        );
      }
    }

    loadOrders();
  }

  async function markPaid(order: Order) {
    const amount = parseFloat(payAmount) || order.balance_amount;
    const newAdvance = Number(order.advance_paid) + amount;
    if (demoMode) {
      const newBalance = Math.max(0, order.total_amount - newAdvance);
      const updatedOrder: Order = {
        ...order,
        advance_paid: newAdvance,
        balance_amount: newBalance,
        payment_status: newBalance <= 0 ? "Paid" : "Partial",
      };
      updateDemoOrder(updatedOrder);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? updatedOrder : o))
      );
      setPayModal(null);
      setPayAmount("");
      return;
    }
    await supabase
      .from("orders")
      .update({ advance_paid: newAdvance })
      .eq("id", order.id);
    setPayModal(null);
    setPayAmount("");
    loadOrders();
  }

  function sendWhatsApp(order: Order) {
    if (!shop) return;
    const trackUrl = getTrackingUrl(shop.slug, order.order_number);
    const msg = `Hi ${order.customer?.name}, aapka Order #${order.order_number} WashDesk par register ho chuka hai! Total Bill: ₹${order.total_amount}, Advance: ₹${order.advance_paid}. Live progress: ${trackUrl}. Dhanyawad!`;
    window.open(getWhatsAppUrl(order.customer?.phone || "", msg), "_blank");
  }

  const tabCounts = {
    all: orders.length,
    Received: orders.filter((o) => o.order_status === "Received").length,
    Processing: orders.filter((o) => o.order_status === "Processing").length,
    Ready: orders.filter((o) => o.order_status === "Ready").length,
    Delivered: orders.filter((o) => o.order_status === "Delivered").length,
  };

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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy">{t("orders.title")}</h1>
            <p className="text-sm text-slate-500">
              {t("orders.subtitle")}
            </p>
          </div>
          <Link href="/orders/new">
            <Button>
              {t("dash.newOrder")} <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>

        <Tabs
          tabs={STATUS_TABS.map((tab) => ({
            value: tab.value,
            label: tStatus(tab.value),
            count: tabCounts[tab.value as keyof typeof tabCounts],
          }))}
          activeTab={activeTab}
          onChange={(v) => {
            setActiveTab(v);
            setLoading(true);
          }}
        />

        {orders.length === 0 ? (
          <EmptyState
            icon={<Package className="w-16 h-16" />}
            title={t("orders.noOrders")}
            description={t("orders.noOrdersDesc")}
            action={
              <Link href="/orders/new">
                <Button>{t("orders.createOrder")}</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((order) => (
              <Card key={order.id} className="card-hover">
                <CardContent className="py-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-lg font-bold text-navy">
                        {generateOrderDisplay(order.order_number)}
                      </p>
                      <p className="text-sm text-slate-500">
                        {order.customer?.name} · {order.customer?.phone}
                      </p>
                    </div>
                    <Badge
                      className={
                        order.order_status === "Ready"
                          ? "bg-emerald-50 text-emerald-700"
                          : order.order_status === "Processing"
                            ? "bg-amber-50 text-amber-700"
                            : order.order_status === "Delivered"
                              ? "bg-slate-700 text-white"
                              : "bg-slate-100 text-slate-600"
                      }
                    >
                      {tStatus(order.order_status)}
                    </Badge>
                  </div>

                  <p className="text-xs text-slate-400">
                    {order.items?.length || 0} {t("common.items")} · {t("common.created")}{" "}
                    {formatDate(order.created_at)}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <div>
                      <span className="text-sm font-semibold text-navy">
                        {formatCurrency(order.total_amount)}
                      </span>
                      {order.balance_amount > 0 && (
                        <span className="ml-2 text-xs text-red-500">
                          {t("common.due")}: {formatCurrency(order.balance_amount)}
                        </span>
                      )}
                    </div>
                    <Badge
                      className={
                        order.payment_status === "Paid"
                          ? "bg-emerald-50 text-emerald-700"
                          : order.payment_status === "Partial"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-red-50 text-red-700"
                      }
                    >
                      {tStatus(order.payment_status)}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    {nextStatus[order.order_status] && (
                      <Button
                        size="sm"
                        onClick={() =>
                          updateStatus(
                            order,
                            nextStatus[order.order_status]!
                          )
                        }
                        className={
                          order.order_status === "Processing"
                            ? "bg-emerald-500 hover:bg-emerald-600"
                            : ""
                        }
                      >
                        {statusActionIcon[order.order_status]}
                        {t(statusActionKey[order.order_status])}
                      </Button>
                    )}

                    {order.payment_status !== "Paid" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPayModal(order)}
                      >
                        <Banknote className="w-4 h-4" />
                        {t("orders.markPaid")}
                      </Button>
                    )}

                    <Link href={`/orders/${order.id}/print`}>
                      <Button size="sm" variant="ghost">
                        <Printer className="w-4 h-4" />
                      </Button>
                    </Link>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => sendWhatsApp(order)}
                    >
                      <MessageCircle className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!payModal}
        onClose={() => setPayModal(null)}
        title={t("orders.recordPayment")}
      >
        {payModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {t("orders.order")} <strong>{generateOrderDisplay(payModal.order_number)}</strong>{" "}
              — {t("orders.balance")}: <strong>{formatCurrency(payModal.balance_amount)}</strong>
            </p>
            <Input
              type="number"
              label={t("orders.paymentAmount")}
              placeholder={String(payModal.balance_amount)}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
            <div className="flex gap-3">
              <Button className="flex-1" onClick={() => markPaid(payModal)}>
                <Banknote className="w-4 h-4" />
                {t("orders.recordPayment")}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setPayAmount(String(payModal.balance_amount));
                }}
              >
                {t("orders.fullAmount")}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
