"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Home, Inbox, MapPin, MessageCircle, Navigation, Phone, PlusCircle, Store as StoreIcon, X, Zap } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, ConfirmDialog, EmptyState, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { NoAccess } from "@/components/ui/no-access";
import { formatCurrency, getWhatsAppUrl } from "@/lib/utils";
import type { OrderRequest } from "@/lib/types/database";
import { fill, mapsLink } from "@/lib/delivery";
import { formatDay } from "@/lib/order-dates";
import { BagPhotos } from "@/components/orders/bag-photos";

const REFRESH_MS = 15000;

export default function RequestsPage() {
  const { repo, stores, scopeStoreIds, can, locked } = useApp();
  const { t, tItem, tServiceType, locale } = useLanguage();
  const toast = useToast();
  const [tab, setTab] = useState<"new" | "done">("new");
  const [rows, setRows] = useState<OrderRequest[] | null>(null);
  const [counts, setCounts] = useState({ new: 0 });
  const [dismiss, setDismiss] = useState<OrderRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0); // refreshed with every load, keeps "x min ago" pure
  const scopeKey = scopeStoreIds.join(",");

  const load = useCallback(async () => {
    try {
      const [list, n] = await Promise.all([repo.listRequests(scopeStoreIds, tab), repo.countNewRequests(scopeStoreIds)]);
      setRows(list);
      setNow(Date.now());
      setCounts({ new: n });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
      setRows((r) => r ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, scopeKey, tab]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRows(null);
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function confirmDismiss() {
    if (!dismiss) return;
    setBusy(true);
    try {
      await repo.setRequestStatus(dismiss.id, "dismissed");
      setDismiss(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  function ago(iso: string): string {
    const mins = Math.floor((now - new Date(iso).getTime()) / 60000);
    if (mins < 1) return t("req.justNow");
    if (mins < 60) return `${mins} ${t("req.min")} ${t("req.ago")}`;
    if (mins < 1440) return `${Math.floor(mins / 60)} ${t("req.hr")} ${t("req.ago")}`;
    return `${Math.floor(mins / 1440)} ${t("req.day")} ${t("req.ago")}`;
  }

  if (!can("orders.view")) return <NoAccess />;

  return (
    <>
      <PageHeader title={t("req.title")} subtitle={t("req.subtitle")} />
      <Tabs
        className="mb-5"
        activeTab={tab}
        onChange={(v) => setTab(v as "new" | "done")}
        tabs={[
          { value: "new", label: t("req.tabNew"), count: counts.new, alert: true },
          { value: "done", label: t("req.tabDone") },
        ]}
      />

      {rows === null ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Inbox className="w-8 h-8" />} title={tab === "new" ? t("req.none") : t("req.noneDone")} description={tab === "new" ? t("req.noneDesc") : undefined} />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const store = stores.find((s) => s.id === r.shop_id);
            const mayAct = r.status === "new" && can("orders.create", r.shop_id) && !locked;
            const reply = getWhatsAppUrl(r.phone, `Hi ${r.name}, this is ${store?.name ?? "the shop"}. We received your laundry order request. `);
            return (
              <Card key={r.id} className="p-5 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-slate-900 truncate">{r.name}</h3>
                    <p className="text-xs text-slate-400">{ago(r.created_at)}{stores.length > 1 && store ? ` · ${store.name}` : ""}</p>
                  </div>
                  {r.status === "converted" && <span className="text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">{t("req.converted")}</span>}
                  {r.status === "dismissed" && <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{t("req.dismissed")}</span>}
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                  <a href={`tel:+91${r.phone}`} className="inline-flex items-center gap-1.5 font-mono hover:text-primary"><Phone className="w-4 h-4" /> {r.phone}</a>
                  <span className={`inline-flex items-center gap-1.5 font-medium ${r.pickup ? "text-primary-dark" : "text-slate-600"}`}>
                    {r.pickup ? <Home className="w-4 h-4" /> : <StoreIcon className="w-4 h-4" />} {r.pickup ? t("req.pickup") : t("req.dropoff")}
                  </span>
                  {r.pickup && r.express && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full"><Zap className="w-3.5 h-3.5" /> {t("dl.fastTag")}</span>
                  )}
                </div>
                {r.delivery_date && <p className="mt-2 text-sm text-slate-600 flex items-center gap-1.5"><CalendarDays className="w-4 h-4 shrink-0" /> {t("req.wantedOn")}: <b className="text-slate-800">{formatDay(r.delivery_date, locale)}</b></p>}
                {r.address && <p className="mt-2 text-sm text-slate-600 flex items-start gap-1.5"><MapPin className="w-4 h-4 mt-0.5 shrink-0" /> {r.address}</p>}
                {r.pickup && r.location && (
                  <a href={mapsLink(r.location)} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                    <Navigation className="w-4 h-4 shrink-0" /> {t("dl.openMap")}{typeof r.distance_km === "number" ? ` · ${fill(t("dl.away"), { km: r.distance_km })}` : ""}
                  </a>
                )}

                <ul className="mt-3 rounded-xl bg-slate-50 border border-slate-100 divide-y divide-slate-100 text-sm">
                  {r.items.map((i, k) => (
                    <li key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0"><b>{i.qty}×</b> {tItem(i.item_name)} <span className="text-slate-400">· {tServiceType(i.service_type)}</span></span>
                      <span className="tabular-nums text-slate-600 shrink-0">{formatCurrency(i.qty * i.price)}</span>
                    </li>
                  ))}
                  {r.pickup && (
                    <li className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="text-slate-600">{t("dl.charge")}</span>
                      <span className={`tabular-nums shrink-0 ${r.delivery_fee === 0 ? "text-emerald-600 font-semibold" : "text-slate-600"}`}>
                        {r.delivery_fee == null ? t("dl.shopConfirms") : r.delivery_fee === 0 ? t("dl.free") : formatCurrency(r.delivery_fee)}
                      </span>
                    </li>
                  )}
                  {r.pickup && (r.express_fee ?? 0) > 0 && (
                    <li className="flex items-center justify-between gap-3 px-3 py-2"><span className="text-slate-600">{t("dl.fast")}</span><span className="tabular-nums text-slate-600 shrink-0">{formatCurrency(r.express_fee ?? 0)}</span></li>
                  )}
                  <li className="flex items-center justify-between px-3 py-2 font-bold"><span>{t("req.est")}</span><span className="tabular-nums">{formatCurrency(r.est_total + (r.pickup ? (r.delivery_fee ?? 0) + (r.express_fee ?? 0) : 0))}</span></li>
                </ul>
                {r.note && <p className="mt-2 text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-2">📝 {r.note}</p>}

                {mayAct && r.pickup && (
                  <div className="mt-3">
                    <BagPhotos owner="request" id={r.id} stages={["pickup"]} canTake={{ pickup: true }} />
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2 pt-1">
                  {mayAct && (
                    <Link href={`/orders/new?request=${r.id}`} className="flex-1 min-w-32">
                      <Button className="w-full"><PlusCircle className="w-4 h-4" /> {t("req.createOrder")}</Button>
                    </Link>
                  )}
                  <a href={`tel:+91${r.phone}`}><Button variant="outline" size="md" aria-label={t("req.call")}><Phone className="w-4 h-4" /></Button></a>
                  <a href={reply} target="_blank" rel="noreferrer"><Button variant="outline" size="md" aria-label={t("req.reply")} className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"><MessageCircle className="w-4 h-4" /></Button></a>
                  {mayAct && <Button variant="ghost" size="md" onClick={() => setDismiss(r)} aria-label={t("req.dismiss")}><X className="w-4 h-4" /></Button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={dismiss !== null}
        onClose={() => setDismiss(null)}
        onConfirm={confirmDismiss}
        title={t("req.dismissTitle")}
        message={t("req.dismissMsg")}
        confirmLabel={t("req.dismiss")}
        cancelLabel={t("common.cancel")}
        danger
        loading={busy}
      />
    </>
  );
}
