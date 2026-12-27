import React from "react";
import Link from "next/link";
import Image from "next/image";
import { formatCurrency, formatDate, generateOrderDisplay } from "@/lib/utils";
import {
  translations,
  ITEM_NAME_TRANSLATIONS,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n/translations";
import type { Order, OrderItem, OrderPhoto, Shop } from "@/lib/types/database";
import { TrackingClient, TrackingLanguageBar } from "./tracking-client";
import { RememberOrder } from "@/components/customer/remember-order";
import { BagPhoto } from "@/components/orders/bag-photos";
import { BillButtons } from "@/components/orders/bill-buttons";
import { fill, orderCharges } from "@/lib/delivery";
import { PHOTO_STAGES, photosByStage } from "@/lib/photos";

/** What the customer sees on their order link. Rendered by the server, and in the browser for demo orders. */
export function TrackingView({ shopSlug, token, shop, order, photos, locale }: { shopSlug: string; token: string; shop: Shop; order: Order; photos: OrderPhoto[]; locale: Locale }) {
  const t = (key: TranslationKey) =>
    translations[locale][key] || translations.en[key] || key;
  const tItem = (name: string) => {
    if (locale === "en") return name;
    return ITEM_NAME_TRANSLATIONS[name.toLowerCase()]?.[locale] || name;
  };
  const tStatus = (status: string) =>
    t(`status.${status}` as TranslationKey);
  const tServiceType = (st: string) =>
    t(`serviceType.${st}` as TranslationKey);

  const items: OrderItem[] = Array.isArray(order.items) ? order.items : [];
  const byStage = photosByStage(photos);
  const charges = orderCharges(order);
  const statuses = ["Received", "Processing", "Ready", "Delivered"];
  const currentIdx = statuses.indexOf(order.order_status);

  return (
    <div className="min-h-screen bg-backdrop">
      <div className="bg-navy text-white py-6 px-4 border-b-4 border-gold">
        <div className="max-w-lg mx-auto text-center">
          <TrackingLanguageBar />
          {shop.logo_url && (
            <Image src={shop.logo_url} alt={shop.name} width={160} height={40} className="h-10 w-auto mx-auto mb-3" />
          )}
          <h1 className="text-lg font-semibold">{shop.name}</h1>
          <p className="text-sm text-white/50">{shop.address}</p>
        </div>
      </div>

      <div className="max-w-lg mx-auto -mt-4 px-4 pb-8 space-y-4">
        <div className="glass rounded-2xl border overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">{t("bill.no")}</p>
              <p className="text-xl font-bold text-navy">
                {generateOrderDisplay(order.order_number)}
              </p>
            </div>
            <span
              className={`px-3 py-1 text-sm font-semibold rounded-full ${
                order.order_status === "Ready"
                  ? "bg-emerald-100 text-emerald-700"
                  : order.order_status === "Processing"
                  ? "bg-amber-100 text-amber-700"
                  : order.order_status === "Delivered"
                  ? "bg-zinc-700 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {tStatus(order.order_status)}
            </span>
          </div>

          <div className="px-6 py-6">
            <div className="flex items-center justify-between relative">
              <div className="absolute top-4 left-6 right-6 h-1 bg-slate-200 rounded-full" />
              <div
                className="absolute top-4 left-6 h-1 bg-primary rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(0, (currentIdx / (statuses.length - 1)) * 100)}%`,
                  maxWidth: "calc(100% - 48px)",
                }}
              />

              {statuses.map((status, idx) => (
                <div
                  key={status}
                  className="relative z-10 flex flex-col items-center"
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                      idx <= currentIdx
                        ? "bg-primary border-primary text-white"
                        : "bg-white border-slate-300 text-slate-400"
                    }`}
                  >
                    {idx <= currentIdx ? "✓" : idx + 1}
                  </div>
                  <span
                    className={`mt-2 text-xs font-medium ${
                      idx <= currentIdx ? "text-primary" : "text-slate-400"
                    }`}
                  >
                    {tStatus(status)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="px-6 pb-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">{t("common.customer")}</span>
              <span className="font-medium">{order.customer?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t("common.created")}</span>
              <span>{formatDate(order.created_at)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t("track.expectedDelivery")}</span>
              <span>{formatDate(order.delivery_date)}</span>
            </div>
          </div>

          <div className="border-t border-slate-100">
            <div className="px-6 py-3">
              <h3 className="text-sm font-semibold text-navy mb-2">{t("track.itemsTitle")}</h3>
              <div className="space-y-2">
                {items.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium">{tItem(item.item_name)}</p>
                      <p className="text-xs text-slate-400">
                        {tServiceType(item.service_type)} × {item.qty}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">
                      {formatCurrency(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 space-y-2">
            {charges.show && (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">{t("dl.clothes")}</span>
                  <span>{formatCurrency(charges.clothes)}</span>
                </div>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-slate-500">{t("dl.charge")}{charges.km !== null ? ` · ${fill(t("dl.away"), { km: charges.km })}` : ""}</span>
                  <span className={charges.delivery === 0 ? "text-emerald-600 font-semibold" : ""}>{charges.delivery === 0 ? t("dl.free") : formatCurrency(charges.delivery)}</span>
                </div>
                {charges.express > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">⚡ {t("dl.fast")}</span>
                    <span>{formatCurrency(charges.express)}</span>
                  </div>
                )}
              </>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">{t("common.total")}</span>
              <span className="font-bold">
                {formatCurrency(order.total_amount)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">{t("common.paid")}</span>
              <span className="text-emerald-600">
                {formatCurrency(order.advance_paid)}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold">
              <span>{t("common.balanceDue")}</span>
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
        </div>

        <div className="glass rounded-2xl border p-5">
          <h2 className="text-base font-semibold text-navy mb-3">{t("bill.title")}</h2>
          <BillButtons shop={shop} order={order} />
        </div>

        {photos.length > 0 && (
          <div className="glass rounded-2xl border p-5">
            <h2 className="text-base font-semibold text-navy">{t("photo.title")}</h2>
            <p className="text-sm text-slate-500 mb-3">{t("photo.customerHint")}</p>
            <div className="grid grid-cols-2 gap-3">
              {PHOTO_STAGES.map((stage) => <BagPhoto key={stage} stage={stage} photo={byStage[stage]} />)}
            </div>
          </div>
        )}

        {shop.upi_id && order.balance_amount > 0 && (
          <TrackingClient
            upiId={shop.upi_id}
            shopName={shop.name}
            balanceAmount={order.balance_amount}
          />
        )}

        <Link
          href={`/order/${encodeURIComponent(shopSlug)}`}
          className="block text-center rounded-2xl bg-primary text-white text-lg font-bold py-4 active:scale-[0.99]"
        >
          {t("co.orderMore")}
        </Link>
        <Link
          href={`/order/${encodeURIComponent(shopSlug)}/my`}
          className="block text-center rounded-2xl glass border text-navy text-lg font-bold py-4 active:scale-[0.99]"
        >
          {t("po.link")}
        </Link>
        <RememberOrder slug={shopSlug} token={token} shopName={shop.name} orderNumber={order.order_number} status={order.order_status} />

        <div className="text-center pt-4">
          <p className="text-xs text-slate-400">
            {t("common.poweredBy")}
          </p>
        </div>
      </div>
    </div>
  );
}
