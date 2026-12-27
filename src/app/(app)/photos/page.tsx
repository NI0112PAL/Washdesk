"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Camera, ChevronLeft, ChevronRight, Phone, Search } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Avatar, Button, Card, EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import { NoAccess } from "@/components/ui/no-access";
import { BagPhoto } from "@/components/orders/bag-photos";
import { StoreTag } from "@/components/orders/bits";
import { fill } from "@/lib/delivery";
import { PHOTO_KEEP_DAYS, PHOTO_STAGES, photosByStage } from "@/lib/photos";
import type { PhotoPage } from "@/lib/photo-groups";
import { formatDateShort, generateOrderDisplay } from "@/lib/utils";

const PAGE = 10;

/** All bag photos, customer by customer, so staff can check whose bag is whose. */
function PhotosInner() {
  const { repo, scopeStoreIds, can } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [search, setSearch] = useState(useSearchParams().get("q") ?? "");
  const [query, setQuery] = useState({ text: search.trim(), page: 1 });
  const [data, setData] = useState<PhotoPage | null>(null);
  const scopeKey = scopeStoreIds.join(",");

  useEffect(() => {
    const id = setTimeout(() => setQuery((q) => (q.text === search.trim() ? q : { text: search.trim(), page: 1 })), 300);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    if (!scopeKey) return;
    let cancelled = false;
    repo
      .listCustomerPhotos(scopeKey.split(","), query.text, PAGE, (query.page - 1) * PAGE)
      .then((d) => !cancelled && setData(d))
      .catch((e) => {
        if (cancelled) return;
        toast.error(e instanceof Error ? e.message : t("common.error"));
        setData((d) => d ?? { rows: [], total: 0 });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, scopeKey, query]);

  if (!can("orders.view")) return <NoAccess />;
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));

  return (
    <>
      <PageHeader title={t("nav.photos")} subtitle={fill(t("photo.pageHint"), { n: PHOTO_KEEP_DAYS })} />
      <div className="relative mb-4 max-w-xl">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("photo.search")} aria-label={t("photo.search")} className="w-full h-11 pl-10 pr-4 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary" />
      </div>

      {!data ? (
        <div className="grid gap-4 xl:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
      ) : data.rows.length === 0 ? (
        <Card><EmptyState icon={<Camera className="w-8 h-8" />} title={t(query.text ? "photo.noMatch" : "photo.noneYet")} description={t("photo.noneYetDesc")} /></Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2 items-start">
          {data.rows.map((c) => (
            <Card key={c.phone} className="p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <Avatar name={c.name} />
                <div className="min-w-0">
                  <h2 className="font-semibold text-slate-900 truncate">{c.name}</h2>
                  <a href={`tel:+91${c.phone}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-primary"><Phone className="w-3.5 h-3.5" /> {c.phone}</a>
                </div>
              </div>
              {c.orders.map((o) => {
                const photos = photosByStage(o.photos);
                return (
                  <section key={o.id} className="mt-4 pt-4 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2 mb-2.5">
                      {o.order_number !== null ? (
                        <Link href={`/orders/${o.id}`} className="font-bold text-primary hover:underline">{generateOrderDisplay(o.order_number)}</Link>
                      ) : (
                        <Link href="/requests" className="font-bold text-primary hover:underline">{t("photo.notOrderYet")}</Link>
                      )}
                      <StoreTag storeId={o.shop_id} />
                      {o.order_status && <StatusBadge status={o.order_status} />}
                      <span className="text-xs text-slate-500">{formatDateShort(o.created_at)}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 max-w-lg">
                      {PHOTO_STAGES.map((stage) => <BagPhoto key={stage} stage={stage} photo={photos[stage]} />)}
                    </div>
                  </section>
                );
              })}
            </Card>
          ))}
        </div>
      )}

      {data && pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-slate-500">{t("common.page")} {query.page} / {pages} · {data.total}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" aria-label={t("common.back")} disabled={query.page <= 1} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}><ChevronLeft className="w-4 h-4" /></Button>
            <Button variant="outline" size="sm" aria-label={t("common.page")} disabled={query.page >= pages} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}><ChevronRight className="w-4 h-4" /></Button>
          </div>
        </div>
      )}
    </>
  );
}

export default function PhotosPage() {
  return <Suspense><PhotosInner /></Suspense>;
}
