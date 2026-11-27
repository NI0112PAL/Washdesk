"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { DEMO_SHOP, getDemoOrders, isSupabaseConfigured, updateDemoOrder } from "@/lib/demo-data";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  Button,
  Badge,
  Spinner,
  Modal,
  Input,
} from "@/components/ui";
import {
  formatCurrency,
  formatDate,
  generateOrderDisplay,
  getTrackingUrl,
  getWhatsAppUrl,
} from "@/lib/utils";
import {
  ArrowLeft,
  Printer,
  MessageCircle,
  Banknote,
  Truck,
  Sparkles,
  CheckCircle,
} from "lucide-react";
import Link from "next/link";
import type { Order, OrderStatus, Shop, OrderItem } from "@/lib/types/database";

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = params.id as string;
  const { demoMode, loading: appLoading } = useApp();
  const { t, tItem, tStatus, tServiceType } = useLanguage();
  const [order, setOrder] = useState<Order | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [payModal, setPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const supabase = createClient();

  useEffect(() => {
    if (appLoading) return;
    loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, demoMode, appLoading]);

  async function loadOrder() {
    if (demoMode || !isSupabaseConfigured()) {
      const demoOrders = getDemoOrders();
      const found = demoOrders.find((o) => o.id === orderId) || demoOrders[0];
      setOrder(found);
      setShop(DEMO_SHOP);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from("orders")
      .select("*, customer:customers(*)")
      .eq("id", orderId)
      .single();
    if (data) {
      const typedOrder = data as Order;
      setOrder(typedOrder);
      const { data: shopData } = await supabase
        .from("shops")
        .select("*")
        .eq("id", typedOrder.shop_id)
        .single();
      setShop((shopData as Shop | null) ?? null);
    }
    setLoading(false);
  }

  async function updateStatus(newStatus: OrderStatus) {
    if (!order) return;
    if (demoMode || !isSupabaseConfigured()) {
      const updatedOrder: Order = { ...order, order_status: newStatus };
      updateDemoOrder(updatedOrder);
      setOrder(updatedOrder);
      return;
    }
    await supabase
      .from("orders")
      .update({ order_status: newStatus })
      .eq("id", order.id);

    if (newStatus === "Ready" && shop) {
      const trackUrl = getTrackingUrl(shop.slug, order.order_number);
      const msg = `Hi ${order.customer?.name}, aapka Order #${order.order_number} READY hai! Balance: ₹${order.balance_amount}. Track: ${trackUrl}`;
      window.open(getWhatsAppUrl(order.customer?.phone || "", msg), "_blank");
    }

    loadOrder();
  }

  async function markPaid() {
    if (!order) return;
    const amount = parseFloat(payAmount) || order.balance_amount;
    const newAdvance = Number(order.advance_paid) + amount;
    if (demoMode || !isSupabaseConfigured()) {
      const newBalance = Math.max(0, order.total_amount - newAdvance);
      const updatedOrder: Order = {
        ...order,
        advance_paid: newAdvance,
        balance_amount: newBalance,
        payment_status: newBalance <= 0 ? "Paid" : "Partial",
      };
      updateDemoOrder(updatedOrder);
      setOrder(updatedOrder);
      setPayModal(false);
      setPayAmount("");
      return;
    }
    await supabase
      .from("orders")
      .update({ advance_paid: newAdvance })
      .eq("id", order.id);
    setPayModal(false);
    setPayAmount("");
    loadOrder();
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-20">
          <Spinner className="w-8 h-8" />
        </div>
      </DashboardLayout>
    );
  }

  if (!order || !shop) {
    return (
      <DashboardLayout>
        <div className="text-center py-20 text-slate-500">{t("detail.notFound")}</div>
      </DashboardLayout>
    );
  }

  const items: OrderItem[] = Array.isArray(order.items) ? order.items : [];
  const statuses: OrderStatus[] = ["Received", "Processing", "Ready", "Delivered"];
  const currentIdx = statuses.indexOf(order.order_status);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-4xl">
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-navy transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> {t("common.backToOrders")}
        </Link>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold text-navy">
              {generateOrderDisplay(order.order_number)}
            </h1>
            <p className="text-sm text-slate-500">
              {order.customer?.name} · {order.customer?.phone}
            </p>
          </div>
          <div className="flex gap-2">
            <Link href={`/orders/${order.id}/print`}>
              <Button variant="outline">
                <Printer className="w-4 h-4" /> {t("common.print")}
              </Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                const trackUrl = getTrackingUrl(shop.slug, order.order_number);
                const msg = `Hi ${order.customer?.name}, Order #${order.order_number} update. Track: ${trackUrl}`;
                window.open(
                  getWhatsAppUrl(order.customer?.phone || "", msg),
                  "_blank"
                );
              }}
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </Button>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Card>
              <CardContent className="py-6">
                <div className="flex items-center justify-between relative">
                  <div className="absolute top-4 left-6 right-6 h-1 bg-slate-200 rounded-full" />
                  <div
                    className="absolute top-4 left-6 h-1 bg-primary rounded-full transition-all"
                    style={{
                      width: `${Math.max(0, (currentIdx / (statuses.length - 1)) * 100)}%`,
                      maxWidth: "calc(100% - 48px)",
                    }}
                  />
                  {statuses.map((s, i) => (
                    <div key={s} className="relative z-10 flex flex-col items-center">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                          i <= currentIdx
                            ? "bg-primary border-primary text-white"
                            : "bg-white border-slate-300 text-slate-400"
                        }`}
                      >
                        {i <= currentIdx ? "✓" : i + 1}
                      </div>
                      <span
                        className={`mt-2 text-xs font-medium ${
                          i <= currentIdx ? "text-primary" : "text-slate-400"
                        }`}
                      >
                        {tStatus(s)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 mt-6 justify-center">
                  {order.order_status === "Received" && (
                    <Button onClick={() => updateStatus("Processing")}>
                      <Sparkles className="w-4 h-4" /> {t("detail.startProcessing")}
                    </Button>
                  )}
                  {order.order_status === "Processing" && (
                    <Button
                      className="bg-emerald-500 hover:bg-emerald-600"
                      onClick={() => updateStatus("Ready")}
                    >
                      <CheckCircle className="w-4 h-4" /> {t("orders.markReady")}
                    </Button>
                  )}
                  {order.order_status === "Ready" && (
                    <Button
                      variant="secondary"
                      onClick={() => updateStatus("Delivered")}
                    >
                      <Truck className="w-4 h-4" /> {t("detail.markDelivered")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <div className="px-6 py-4 border-b border-slate-100">
                <h3 className="font-semibold text-navy">{t("detail.orderItems")}</h3>
              </div>
              <div className="divide-y divide-slate-50">
                {items.map((item, i) => (
                  <div key={i} className="px-6 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-navy">
                        {tItem(item.item_name)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {tServiceType(item.service_type)} × {item.qty}
                      </p>
                      {item.notes && (
                        <p className="text-xs text-amber-600 mt-0.5">
                          📝 {item.notes}
                        </p>
                      )}
                    </div>
                    <span className="text-sm font-semibold text-navy">
                      {formatCurrency(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardContent className="py-4 space-y-3">
                <h3 className="font-semibold text-navy">{t("detail.payment")}</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t("common.total")}</span>
                    <span className="font-bold">
                      {formatCurrency(order.total_amount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t("common.paid")}</span>
                    <span className="text-emerald-600">
                      {formatCurrency(order.advance_paid)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold pt-2 border-t border-slate-100">
                    <span>{t("orders.balance")}</span>
                    <span
                      className={
                        order.balance_amount > 0
                          ? "text-red-600"
                          : "text-emerald-600"
                      }
                    >
                      {formatCurrency(order.balance_amount)}
                    </span>
                  </div>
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
                {order.payment_status !== "Paid" && (
                  <Button
                    className="w-full"
                    variant="outline"
                    onClick={() => setPayModal(true)}
                  >
                    <Banknote className="w-4 h-4" /> {t("orders.recordPayment")}
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-4 space-y-2 text-sm">
                <h3 className="font-semibold text-navy">{t("detail.details")}</h3>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t("common.created")}</span>
                  <span>{formatDate(order.created_at)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t("common.delivery")}</span>
                  <span>{formatDate(order.delivery_date)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t("common.items")}</span>
                  <span>{items.length} {t("detail.types")}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Modal open={payModal} onClose={() => setPayModal(false)} title={t("orders.recordPayment")}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {t("orders.balance")}: <strong>{formatCurrency(order.balance_amount)}</strong>
          </p>
          <Input
            type="number"
            label={t("orders.paymentAmount")}
            placeholder={String(order.balance_amount)}
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
          />
          <Button className="w-full" onClick={markPaid}>
            <Banknote className="w-4 h-4" /> {t("orders.recordPayment")}
          </Button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
