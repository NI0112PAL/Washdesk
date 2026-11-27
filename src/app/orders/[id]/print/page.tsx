"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { DEMO_SHOP, getDemoOrders, isSupabaseConfigured } from "@/lib/demo-data";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate, generateOrderDisplay } from "@/lib/utils";
import { Spinner } from "@/components/ui";
import type { Order, Shop, OrderItem } from "@/lib/types/database";

export default function PrintPage() {
  const params = useParams();
  const orderId = params.id as string;
  const { demoMode, loading: appLoading } = useApp();
  const { t, tItem, tStatus, tServiceType } = useLanguage();
  const [order, setOrder] = useState<Order | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [printMode, setPrintMode] = useState<"bill" | "tags">("bill");
  const [loading, setLoading] = useState(true);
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
    const { data: orderData } = await supabase
      .from("orders")
      .select("*, customer:customers(*)")
      .eq("id", orderId)
      .single();

    if (orderData) {
      const typedOrder = orderData as Order;
      setOrder(typedOrder);
      const { data: shopData } = await supabase
        .from("shops")
        .select("*")
        .eq("id", typedOrder.shop_id)
        .single();
      if (shopData) setShop(shopData as Shop);
    }
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  if (!order || !shop) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-slate-500">{t("detail.notFound")}</p>
      </div>
    );
  }

  const trackUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/track/${shop.slug}/${order.order_number}`;
  const items: OrderItem[] = Array.isArray(order.items) ? order.items : [];

  return (
    <div className="min-h-screen bg-white">
      <div className="no-print flex flex-wrap items-center gap-3 p-4 bg-slate-50 border-b">
        <button
          onClick={() => setPrintMode("bill")}
          className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
            printMode === "bill"
              ? "bg-primary text-white"
              : "bg-white border border-slate-200 text-slate-600"
          }`}
        >
          {t("print.customerBill")}
        </button>
        <button
          onClick={() => setPrintMode("tags")}
          className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
            printMode === "tags"
              ? "bg-primary text-white"
              : "bg-white border border-slate-200 text-slate-600"
          }`}
        >
          {t("print.itemTags")}
        </button>
        <LanguageSwitcher className="ml-auto" />
        <button
          onClick={() => window.print()}
          className="px-4 py-2 bg-navy text-white text-sm font-medium rounded-lg cursor-pointer hover:bg-navy-light"
        >
          🖨️ {t("print.printBtn")}
        </button>
      </div>

      {printMode === "bill" ? (
        <div className="max-w-[80mm] mx-auto p-4 text-xs font-mono">
          <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
            <h1 className="text-base font-bold">{shop.name}</h1>
            <p className="text-[10px] text-slate-500">{shop.address}</p>
            <p className="text-[10px] text-slate-500">{t("print.ph")} {shop.phone}</p>
          </div>

          <div className="border-b border-dashed border-slate-300 pb-3 mb-3 space-y-1">
            <div className="flex justify-between">
              <span>{t("orders.order")}:</span>
              <span className="font-bold">
                {generateOrderDisplay(order.order_number)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t("common.created")}:</span>
              <span>{formatDate(order.created_at)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t("common.customer")}:</span>
              <span>{order.customer?.name}</span>
            </div>
            <div className="flex justify-between">
              <span>{t("common.phone")}:</span>
              <span>{order.customer?.phone}</span>
            </div>
            <div className="flex justify-between">
              <span>{t("common.delivery")}:</span>
              <span>{formatDate(order.delivery_date)}</span>
            </div>
          </div>

          <div className="border-b border-dashed border-slate-300 pb-3 mb-3">
            <div className="flex justify-between font-bold mb-2">
              <span className="flex-1">{t("common.item")}</span>
              <span className="w-8 text-center">{t("common.qty")}</span>
              <span className="w-16 text-right">{t("common.amt")}</span>
            </div>
            {items.map((item, i) => (
              <div key={i} className="flex justify-between py-0.5">
                <span className="flex-1 truncate">
                  {tItem(item.item_name)} ({tServiceType(item.service_type)})
                </span>
                <span className="w-8 text-center">{item.qty}</span>
                <span className="w-16 text-right">
                  ₹{(item.price * item.qty).toFixed(0)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1 mb-3">
            <div className="flex justify-between font-bold">
              <span>{t("common.total")}</span>
              <span>{formatCurrency(order.total_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t("common.advance")}</span>
              <span>{formatCurrency(order.advance_paid)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm">
              <span>{t("common.balanceDue")}</span>
              <span>{formatCurrency(order.balance_amount)}</span>
            </div>
          </div>

          <div className="text-center border-t border-dashed border-slate-300 pt-3 space-y-2">
            <p className="text-[10px] text-slate-500">
              {t("print.trackOnline")}
            </p>
            <p className="text-[9px] break-all text-primary">{trackUrl}</p>
            <p className="text-[10px] text-slate-400 mt-2">
              {t("print.thankYou")} {shop.name}!
            </p>
            <p className="text-[9px] text-slate-300">{t("common.poweredBy")}</p>
          </div>
        </div>
      ) : (
        <div className="max-w-[80mm] mx-auto p-2">
          {items.map((item, idx) =>
            Array.from({ length: item.qty }, (_, qIdx) => (
              <div
                key={`${idx}-${qIdx}`}
                className="border border-dashed border-slate-400 rounded-lg p-3 mb-3 text-xs font-mono break-inside-avoid"
              >
                <div className="flex justify-between items-start mb-2">
                  <span className="font-bold text-sm">
                    {generateOrderDisplay(order.order_number)}
                  </span>
                  <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded">
                    {qIdx + 1}/{item.qty}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t("common.item")}:</span>
                    <span className="font-semibold">{tItem(item.item_name)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t("common.service")}:</span>
                    <span>{tServiceType(item.service_type)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t("common.customer")}:</span>
                    <span>{order.customer?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t("print.due")}</span>
                    <span>{formatDate(order.delivery_date)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t("common.status")}:</span>
                    <span className="font-bold text-primary">
                      {tStatus(order.order_status)}
                    </span>
                  </div>
                </div>
                {item.notes && (
                  <div className="mt-2 p-1.5 bg-amber-50 border border-amber-200 rounded text-[10px]">
                    📝 {item.notes}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
