"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, MapPin, MessageCircle, Phone, Printer } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Button, Card, CardHeader, EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import { OrderActions, useOrderActions } from "@/components/orders/order-actions";
import { BagPhotos } from "@/components/orders/bag-photos";
import { BillButtons } from "@/components/orders/bill-buttons";
import { DeliveryTime, PickDropTag, StoreTag } from "@/components/orders/bits";
import { fill, orderCharges } from "@/lib/delivery";
import { formatCurrency, formatDate, generateOrderDisplay } from "@/lib/utils";
import { ORDER_STATUSES } from "@/lib/types/database";
import type { OrderDetail } from "@/lib/data/types";
import type { TranslationKey } from "@/lib/i18n/translations";

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { repo, can, locked } = useApp();
  const { t, tItem, tServiceType, tStatus } = useLanguage();
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setDetail(await repo.getOrderDetail(id));
    } finally {
      setLoading(false);
    }
  }, [repo, id]);
  useEffect(() => {
    void load();
  }, [load]);
  const { whatsapp } = useOrderActions(load);

  if (loading) return <div className="space-y-4 max-w-5xl"><Skeleton className="h-10 w-64" /><Skeleton className="h-40 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>;
  if (!detail)
    return (
      <EmptyState title={t("detail.notFound")} action={<Link href="/orders"><Button variant="outline"><ArrowLeft className="w-4 h-4" /> {t("common.backToOrders")}</Button></Link>} />
    );

  const { order, store, payments, events } = detail;
  const idx = ORDER_STATUSES.indexOf(order.order_status);
  const charges = orderCharges(order);
  const mayPhoto = can("orders.updateStatus", order.shop_id) && !locked;
  const delivered = order.order_status === "Delivered";

  return (
    <div className="max-w-5xl space-y-5">
      <Link href="/orders" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="w-4 h-4" /> {t("common.backToOrders")}</Link>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 flex-wrap">
            {generateOrderDisplay(order.order_number)} <StoreTag storeId={order.shop_id} />
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <StatusBadge status={order.order_status} />
            <StatusBadge status={order.payment_status} />
            <PickDropTag order={order} />
            <DeliveryTime order={order} />
          </div>
        </div>
        <Link href={`/orders/${order.id}/print`}><Button variant="outline"><Printer className="w-4 h-4" /> {t("common.print")}</Button></Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <Card className="p-4 sm:p-5">
            <ol className="flex items-start relative" aria-label={t("common.status")}>
              {/* Track runs between the first and last circle centres (each column is an equal share) */}
              <div className="absolute top-4 h-1 bg-slate-200 rounded-full" style={{ left: `${50 / ORDER_STATUSES.length}%`, right: `${50 / ORDER_STATUSES.length}%` }} />
              <div className="absolute top-4 h-1 bg-primary rounded-full transition-all" style={{ left: `${50 / ORDER_STATUSES.length}%`, width: `${((100 * (ORDER_STATUSES.length - 1)) / ORDER_STATUSES.length) * (idx / (ORDER_STATUSES.length - 1))}%` }} />
              {ORDER_STATUSES.map((s, i) => (
                <li key={s} className="relative z-10 flex flex-col items-center gap-2 flex-1 min-w-0 px-0.5">
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${i <= idx ? "bg-primary border-primary text-white" : "bg-white border-slate-300 text-slate-400"}`}>{i <= idx ? "✓" : i + 1}</span>
                  <span className={`text-[11px] sm:text-xs font-medium text-center leading-tight break-words max-w-full ${i <= idx ? "text-primary" : "text-slate-400"}`}>{tStatus(s)}</span>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex justify-center"><OrderActions order={order} onChanged={load} size="md" /></div>
          </Card>

          <Card>
            <CardHeader title={t("detail.orderItems")} />
            <ul className="divide-y divide-slate-100">
              {order.items.map((it, i) => (
                <li key={i} className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 break-words">
                    <p className="text-sm font-medium text-slate-900">{tItem(it.item_name)} <span className="text-slate-400">× {it.qty}</span></p>
                    <p className="text-xs text-slate-500">{tServiceType(it.service_type)} · {formatCurrency(it.price)}</p>
                    {it.notes && <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-0.5 mt-1 inline-block">📝 {it.notes}</p>}
                  </div>
                  <span className="text-sm font-semibold tabular-nums shrink-0">{formatCurrency(it.price * it.qty)}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-4 sm:p-5">
            <h3 className="font-semibold text-slate-900">{t("photo.title")}</h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-3">{t("photo.shopHint")}</p>
            <BagPhotos
              key={order.order_status} // the delivery photo may have been taken in the delivery step
              owner="order"
              id={order.id}
              canTake={{ pickup: mayPhoto && !delivered, delivery: mayPhoto && (order.order_status === "Ready" || delivered) }}
              final={delivered}
            />
          </Card>

          <Card>
            <CardHeader title={t("detail.timeline")} />
            <ol className="p-5 space-y-4">
              {events.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="mt-1.5 w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-slate-900">{e.from_status ? `${tStatus(e.from_status)} → ${tStatus(e.to_status)}` : t("detail.created")}</p>
                    <p className="text-xs text-slate-500">{formatDate(e.created_at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5 space-y-2.5">
            <h3 className="font-semibold text-slate-900">{t("common.customer")}</h3>
            <p className="font-medium text-slate-800">{order.customer?.name}</p>
            {order.customer?.phone && <a href={`tel:${order.customer.phone}`} className="flex items-center gap-2 text-sm text-primary"><Phone className="w-4 h-4" /> {order.customer.phone}</a>}
            {order.customer?.address && <p className="flex items-start gap-2 text-sm text-slate-500"><MapPin className="w-4 h-4 mt-0.5 shrink-0" /> {order.customer.address}</p>}
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="font-semibold text-slate-900">{t("detail.payment")}</h3>
            <dl className="space-y-1.5 text-sm">
              {charges.show && (
                <>
                  <div className="flex justify-between"><dt className="text-slate-500">{t("dl.clothes")}</dt><dd className="tabular-nums">{formatCurrency(charges.clothes)}</dd></div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">{t("dl.charge")}{charges.km !== null ? ` · ${fill(t("dl.away"), { km: charges.km })}` : ""}</dt>
                    <dd className={`tabular-nums shrink-0 ${charges.delivery === 0 ? "text-emerald-600" : ""}`}>{charges.delivery === 0 ? t("dl.free") : formatCurrency(charges.delivery)}</dd>
                  </div>
                  {charges.express > 0 && <div className="flex justify-between"><dt className="text-slate-500">{t("dl.fast")}</dt><dd className="tabular-nums">{formatCurrency(charges.express)}</dd></div>}
                </>
              )}
              <div className="flex justify-between"><dt className="text-slate-500">{t("common.total")}</dt><dd className="font-bold tabular-nums">{formatCurrency(order.total_amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">{t("common.paid")}</dt><dd className="text-emerald-600 tabular-nums">{formatCurrency(order.advance_paid)}</dd></div>
              <div className="flex justify-between font-bold pt-2 border-t border-slate-100"><dt>{t("orders.balance")}</dt><dd className={`tabular-nums ${order.balance_amount > 0 ? "text-red-600" : "text-emerald-600"}`}>{formatCurrency(order.balance_amount)}</dd></div>
            </dl>
            {payments.length > 0 && (
              <ul className="pt-3 border-t border-slate-100 space-y-2">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between text-xs text-slate-600">
                    <span className="min-w-0">{formatDate(p.created_at)} · {t(`method.${p.method}` as TranslationKey)}</span>
                    <span className="font-semibold tabular-nums text-slate-800 shrink-0 pl-2">{formatCurrency(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="font-semibold text-slate-900">{t("bill.title")}</h3>
            <Button variant="success" className="w-full" onClick={() => whatsapp(order, "created")}><MessageCircle className="w-4 h-4" /> {t("bill.send")}</Button>
            <BillButtons shop={store} order={order} />
          </Card>

          <Card className="p-5 space-y-2 text-sm">
            <h3 className="font-semibold text-slate-900 mb-1">{t("detail.details")}</h3>
            <div className="flex justify-between gap-3"><span className="text-slate-500">{t("pos.store")}</span><span className="text-right">{store.name}</span></div>
            <div className="flex justify-between gap-3"><span className="text-slate-500">{t("common.created")}</span><span className="text-right">{formatDate(order.created_at)}</span></div>
            <div className="flex justify-between gap-3"><span className="text-slate-500">{t("common.delivery")}</span><span className="text-right">{formatDate(order.delivery_date)}</span></div>
          </Card>
        </div>
      </div>
    </div>
  );
}
