"use client";

import React from "react";
import { Clock, Truck, Zap } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Badge, StatusBadge } from "@/components/ui";
import { cn, formatDate } from "@/lib/utils";
import type { Order } from "@/lib/types/database";

export function isOverdue(o: Pick<Order, "order_status" | "delivery_date">) {
  return o.order_status !== "Delivered" && new Date(o.delivery_date).getTime() < Date.now();
}

/** Shows the store code only when the user can see more than one store. */
export function StoreTag({ storeId }: { storeId: string }) {
  const { stores } = useApp();
  if (stores.length < 2) return null;
  const s = stores.find((x) => x.id === storeId);
  if (!s) return null;
  return (
    <Badge variant="outline" className="text-[11px] py-0 bg-white" title={s.name}>
      {s.code || s.name.slice(0, 3)}
    </Badge>
  );
}

export function DeliveryTime({ order }: { order: Pick<Order, "order_status" | "delivery_date"> }) {
  const { t } = useLanguage();
  const late = isOverdue(order);
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-1 text-xs", late ? "text-red-600 font-semibold" : "text-slate-500")}>
      <Clock className="w-3 h-3 shrink-0" />
      {late && <span className="whitespace-nowrap">{t("orders.overdue")} ·</span>}
      <span className="whitespace-nowrap">{formatDate(order.delivery_date)}</span>
    </span>
  );
}

export function OrderStatusPair({ order }: { order: Order }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusBadge status={order.order_status} />
      <StatusBadge status={order.payment_status} />
      <PickDropTag order={order} />
    </div>
  );
}

/** "FAST" for fast pick & drop orders, a truck for normal pick & drop; nothing for counter orders. */
export function PickDropTag({ order }: { order: Pick<Order, "pickup" | "express"> }) {
  const { t } = useLanguage();
  if (order.express)
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full whitespace-nowrap">
        <Zap className="w-3 h-3" /> {t("dl.fastTag")}
      </span>
    );
  if (order.pickup)
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-full whitespace-nowrap" title={t("dl.title")}>
        <Truck className="w-3 h-3" /> {t("dl.title")}
      </span>
    );
  return null;
}
