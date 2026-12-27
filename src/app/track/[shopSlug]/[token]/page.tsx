import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { isMongoConfigured } from "@/lib/demo-data";
import { findStoreBySlug } from "@/lib/data/public-store";
import { Order as OrderModel, Customer as CustModel, OrderPhoto as PhotoModel } from "@/lib/mongodb/models";
import { translations, type Locale, type TranslationKey } from "@/lib/i18n/translations";
import type { Order, OrderPhoto, Shop } from "@/lib/types/database";
import { orderDeliveryOut } from "@/lib/delivery";
import { DemoTracking } from "./demo-tracking";
import { TrackingView } from "./tracking-view";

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

  let shop: Shop | null = null;
  let order: Order | null = null;
  let photos: OrderPhoto[] = [];

  // No MongoDB, or no real shop with the "demo" slug: show the built-in sample.
  const storeDoc = isMongoConfigured()
    ? await findStoreBySlug(shopSlug) // null for "demo" when the database is down or slow
    : null;

  if (!storeDoc) {
    if (shopSlug === "demo") return <DemoTracking token={token} locale={locale} />;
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
      const photoDocs = await PhotoModel.find({ order_id: orderDoc._id }).select("stage created_at").sort({ created_at: 1 }).lean();
      photos = photoDocs.map((p) => ({
        id: String(p._id), ref_id: String(orderDoc._id), stage: p.stage, created_at: p.created_at.toISOString(),
        url: `/api/order-photo/${p._id}?token=${encodeURIComponent(token)}&v=${p.created_at.getTime()}`,
      }));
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

  return <TrackingView shopSlug={shopSlug} token={token} shop={shop} order={order} photos={photos} locale={locale} />;
}
