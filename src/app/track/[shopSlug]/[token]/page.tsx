import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { cookies } from "next/headers";
import { loadTracked, type PendingOrder } from "@/lib/data/tracking";
import { photosOf } from "@/lib/photos";
import { cn, formatCurrency, formatDate, formatDateShort, generateOrderDisplay } from "@/lib/utils";
import {
  translations,
  ITEM_NAME_TRANSLATIONS,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n/translations";
import type { OrderItem, OrderPhoto, Store } from "@/lib/types/database";
import { PhotoGrid } from "@/components/ui/photos";
import { LiveRefresh } from "./live-refresh";
import { TrackingClient, TrackingLanguageBar } from "./tracking-client";
import { RememberOrder } from "@/components/customer/remember-order";
import { fill, orderCharges } from "@/lib/delivery";

interface PageProps {
  params: Promise<{ shopSlug: string; token: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { shopSlug } = await params;
  return { manifest: `/order/${encodeURIComponent(shopSlug)}/manifest.webmanifest` };
}

export default async function TrackingPage({ params }: PageProps) {
  const { shopSlug, token } = await params;
  const cookieStore = await cookies();
  const langCookie = cookieStore.get("washdesk_lang")?.value;
  const locale: Locale =
    langCookie === "hi" || langCookie === "gu" ? langCookie : "en";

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

  const { shop, order, pending, photos } = await loadTracked(shopSlug, token);

  if (!shop) {
    return (
      <div className="min-h-screen bg-backdrop flex items-center justify-center p-4">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-navy mb-2">{t("track.shopNotFound")}</h1>
          <p className="text-slate-500">{t("track.shopNotFoundDesc")}</p>
        </div>
      </div>
    );
  }

  if (pending) return <PendingView shop={shop} pending={pending} photos={photos} t={t} tItem={tItem} />;

  if (!order) {
    return (
      <div className="min-h-screen bg-backdrop flex items-center justify-center p-4">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-navy mb-2">
            {t("track.orderNotFound")}
          </h1>
          <p className="text-slate-500">
            {t("orders.order")} {t("track.orderNotFoundDesc")}
          </p>
        </div>
      </div>
    );
  }

  const items: OrderItem[] = Array.isArray(order.items) ? order.items : [];
  const charges = orderCharges(order);
  const statuses = ["Received", "Processing", "Ready", "Delivered"];
  const currentIdx = statuses.indexOf(order.order_status);

  return (
    <div className="min-h-screen bg-backdrop">
      <LiveRefresh />
      <ShopHeader shop={shop} />

      <div className="max-w-lg mx-auto -mt-4 px-4 pb-8 space-y-4">
        <div className="glass rounded-2xl border overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">{t("orders.order")}</p>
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
              <span className="font-bold">{formatDate(order.delivery_date)}</span>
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

          <Photos photos={photos} t={t} />

          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 space-y-2">
            {(charges.show || charges.discount > 0) && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">{t("dl.clothes")}</span>
                <span>{formatCurrency(charges.clothes)}</span>
              </div>
            )}
            {charges.show && (
              <>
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
            {charges.discount > 0 && (
              <div className="flex justify-between text-sm text-emerald-600 font-semibold">
                <span>{t("pos.discount")}</span>
                <span>− {formatCurrency(charges.discount)}</span>
              </div>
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

type T = (key: TranslationKey) => string;

function ShopHeader({ shop }: { shop: Store }) {
  return (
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
  );
}

/** Photos of the clothes, so the customer can check the same items came back. */
function Photos({ photos, t }: { photos: OrderPhoto[]; t: T }) {
  const stages = (["customer", "pickup", "drop"] as const)
    .map((stage) => ({ stage, list: photosOf(photos, stage) }))
    .filter((s) => s.list.length > 0);
  if (stages.length === 0) return null;
  return (
    <div className="px-6 py-4 border-t border-slate-100 space-y-3">
      {stages.map((s) => (
        <div key={s.stage}>
          <h3 className="text-sm font-semibold text-navy mb-2">{t(`photo.${s.stage}`)}</h3>
          <PhotoGrid photos={s.list} />
        </div>
      ))}
    </div>
  );
}

/** The customer has sent the order; the shop has not made the bill yet (or has declined it). */
function PendingView({ shop, pending, photos, t, tItem }: { shop: Store; pending: PendingOrder; photos: OrderPhoto[]; t: T; tItem: (name: string) => string }) {
  const declined = pending.status === "dismissed";
  const total = pending.est_total + (pending.delivery_fee ?? 0) + (pending.express_fee ?? 0);
  return (
    <div className="min-h-screen bg-backdrop">
      <LiveRefresh />
      <ShopHeader shop={shop} />
      <div className="max-w-lg mx-auto -mt-4 px-4 pb-8 space-y-4">
        <div className="glass rounded-2xl border overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 text-center">
            <span className={cn("inline-block px-3 py-1 text-sm font-semibold rounded-full", declined ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800")}>
              {t(declined ? "status.Declined" : "status.Requested")}
            </span>
            <p className="mt-3 text-base text-slate-700">{t(declined ? "track.declinedDesc" : "track.waitingDesc")}</p>
          </div>
          <div className="px-6 py-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">{t("common.customer")}</span>
              <span className="font-medium">{pending.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t("co.sentOn")}</span>
              <span>{formatDate(pending.created_at)}</span>
            </div>
            {pending.wanted_date && (
              <div className="flex justify-between">
                <span className="text-slate-500">{t("track.wantedDate")}</span>
                <span className="font-bold">{formatDateShort(pending.wanted_date)}</span>
              </div>
            )}
          </div>
          <div className="px-6 py-3 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-navy mb-2">{t("track.itemsTitle")}</h3>
            {pending.items.map((item, i) => (
              <div key={i} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0 text-sm">
                <span className="font-medium">{item.qty} × {tItem(item.item_name)}</span>
                <span className="font-semibold">{formatCurrency(item.price * item.qty)}</span>
              </div>
            ))}
          </div>
          <Photos photos={photos} t={t} />
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-between text-sm font-bold">
            <span>{t("co.estTotal")}</span>
            <span>{formatCurrency(total)}</span>
          </div>
        </div>

        {shop.phone && (
          <a href={`tel:+91${shop.phone.replace(/\D/g, "").slice(-10)}`} className="block text-center rounded-2xl bg-navy text-white text-lg font-bold py-4 active:scale-[0.99]">
            {t("co.call")}
          </a>
        )}
        <Link href={`/order/${encodeURIComponent(shop.slug)}`} className="block text-center rounded-2xl bg-primary text-white text-lg font-bold py-4 active:scale-[0.99]">
          {t("co.orderMore")}
        </Link>
      </div>
    </div>
  );
}
