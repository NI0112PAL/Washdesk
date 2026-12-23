import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { cookies } from "next/headers";
import { DEMO_TRACKING_ORDERS, DEMO_TRACKING_STORE, isMongoConfigured } from "@/lib/demo-data";
import { connectDB } from "@/lib/mongodb/connection";
import { Store as StoreModel, Order as OrderModel, Customer as CustModel } from "@/lib/mongodb/models";
import { formatCurrency, formatDate, generateOrderDisplay } from "@/lib/utils";
import {
  translations,
  ITEM_NAME_TRANSLATIONS,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n/translations";
import type { Order, Shop, OrderItem } from "@/lib/types/database";
import { TrackingClient, TrackingLanguageBar } from "./tracking-client";
import { RememberOrder } from "@/components/customer/remember-order";
import { fill, orderCharges, orderDeliveryOut } from "@/lib/delivery";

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

  let shop: Shop | null = null;
  let order: Order | null = null;

  // No MongoDB, or no real shop with the "demo" slug: show the built-in sample.
  const storeDoc = isMongoConfigured()
    ? await connectDB().then(() => StoreModel.findOne({ slug: shopSlug }).lean())
    : null;

  if (!storeDoc) {
    if (shopSlug === "demo") {
      shop = DEMO_TRACKING_STORE;
      order =
        DEMO_TRACKING_ORDERS.find((o) => String(o.order_number) === token) ||
        DEMO_TRACKING_ORDERS[0];
    }
  } else {
    shop = {
      id: String(storeDoc._id), org_id: String(storeDoc.org_id), code: storeDoc.code,
      name: storeDoc.name, slug: storeDoc.slug, logo_url: storeDoc.logo_url,
      phone: storeDoc.phone, address: storeDoc.address, upi_id: storeDoc.upi_id,
      whatsapp_enabled: storeDoc.whatsapp_enabled, whatsapp_provider: storeDoc.whatsapp_provider,
      created_at: storeDoc.created_at instanceof Date ? storeDoc.created_at.toISOString() : String(storeDoc.created_at),
    };
    const orderDoc = await OrderModel.findOne({ shop_id: storeDoc._id, public_token: token }).lean();
    if (orderDoc) {
      const custDoc = await CustModel.findById(orderDoc.customer_id).lean();
      order = {
        id: String(orderDoc._id), shop_id: String(orderDoc.shop_id), order_number: orderDoc.order_number,
        public_token: orderDoc.public_token, customer_id: String(orderDoc.customer_id),
        items: orderDoc.items, total_amount: orderDoc.total_amount, advance_paid: orderDoc.advance_paid,
        balance_amount: orderDoc.balance_amount, payment_status: orderDoc.payment_status,
        order_status: orderDoc.order_status, delivery_date: orderDoc.delivery_date,
        ...orderDeliveryOut(orderDoc),
        created_at: orderDoc.created_at instanceof Date ? orderDoc.created_at.toISOString() : String(orderDoc.created_at),
        customer: custDoc ? { id: String(custDoc._id), org_id: String(custDoc.org_id), shop_id: String(custDoc.shop_id), phone: custDoc.phone, name: custDoc.name, address: custDoc.address || "" } : undefined,
      };
    }
  }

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
