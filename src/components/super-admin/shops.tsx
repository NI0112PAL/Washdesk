"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Building2, Download, ExternalLink, MapPin, MessageCircle, Phone, Search, ShoppingBag, Store } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, EmptyState, Input, Select, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import type { AdminStore } from "@/lib/types/database";
import type { AdminOverview, OverviewStore } from "@/lib/admin-overview";
import { exportAdminBackup } from "@/lib/export-backup";
import { formatCurrency } from "@/lib/utils";

/** Super Admin: every shop on the platform, with its orders and revenue. */
export function ShopsModule() {
  const { repo } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [stores, setStores] = useState<AdminStore[] | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [search, setSearch] = useState("");
  const [orgId, setOrgId] = useState("");
  const [backingUp, setBackingUp] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([repo.adminListStores(), repo.adminOverview()]).then(
      ([s, o]) => { if (live) { setStores(s); setOverview(o); } },
      (e) => {
        if (!live) return;
        setStores([]);
        toast.error(e instanceof Error ? e.message : t("common.error"));
      },
    );
    return () => { live = false; };
    // t() is a new function every render; only reload when the data source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo]);

  const stats = useMemo(() => new Map((overview?.store_stats ?? []).map((s) => [s.shop_id, s])), [overview]);
  const orgStatus = useMemo(() => new Map((overview?.businesses_list ?? []).map((b) => [b.id, b.status])), [overview]);
  const orgOptions = useMemo(() => {
    const seen = new Map<string, string>();
    stores?.forEach((s) => seen.set(s.org_id, s.org_name || "—"));
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  }, [stores]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (stores ?? [])
      .filter((s) => !orgId || s.org_id === orgId)
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.org_name.toLowerCase().includes(q) || s.phone.includes(q) || s.address.toLowerCase().includes(q) || s.slug.includes(q))
      .sort((a, b) => (stats.get(b.id)?.billed ?? 0) - (stats.get(a.id)?.billed ?? 0) || a.name.localeCompare(b.name));
  }, [stores, search, orgId, stats]);

  async function downloadBackup() {
    if (!stores?.length) return;
    setBackingUp(true);
    try {
      await exportAdminBackup({ stores });
      toast.success(t("backup.done"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBackingUp(false);
    }
  }

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label={t("admin.totalStores")} value={stores?.length ?? "…"} icon={<Store className="w-5 h-5" />} />
        <StatCard label={t("admin.totalOrgs")} value={stores ? orgOptions.length : "…"} icon={<Building2 className="w-5 h-5" />} tone="violet" />
        <StatCard label={t("admin.whatsappOn")} value={overview?.stores.whatsapp_enabled ?? "…"} icon={<MessageCircle className="w-5 h-5" />} tone="emerald" />
        <StatCard label={t("admin.shopsNoOrders")} value={overview?.stores.without_orders ?? "…"} icon={<ShoppingBag className="w-5 h-5" />} tone="amber" />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end gap-3 mb-4">
        <div className="flex-1 min-w-0">
          <Input icon={<Search className="w-4 h-4" />} placeholder={t("admin.searchShops")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("admin.searchShops")} />
        </div>
        <Select
          wrapperClassName="sm:w-60"
          aria-label={t("admin.allBusinesses")}
          value={orgId}
          onChange={(e) => setOrgId(e.target.value)}
          options={[{ value: "", label: t("admin.allBusinesses") }, ...orgOptions]}
        />
        <Button variant="outline" onClick={downloadBackup} loading={backingUp} disabled={!stores?.length}>
          <Download className="w-4 h-4" /> {t("backup.btn")}
        </Button>
      </div>

      {!stores ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : filtered.length === 0 ? (
        <Card><EmptyState icon={<Store className="w-8 h-8" />} title={t("admin.noStores")} /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <ShopCard key={s.id} shop={s} stat={stats.get(s.id)} orgExpired={orgStatus.get(s.org_id) === "expired"} />
          ))}
        </div>
      )}
    </>
  );
}

function ShopCard({ shop: s, stat, orgExpired }: { shop: AdminStore; stat?: OverviewStore; orgExpired: boolean }) {
  const { t } = useLanguage();
  return (
    <Card className="p-5 flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900 truncate">{s.name}</h3>
          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 min-w-0">
            <Building2 className="w-3 h-3 shrink-0" /> <span className="truncate">{s.org_name || "—"}</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {s.code && <span className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded">{s.code}</span>}
          {orgExpired && <StatusBadge status="expired" label={t("admin.expired")} />}
        </div>
      </div>

      <div className="space-y-1.5 text-sm text-slate-600 mb-4">
        <p className="flex items-center gap-2 min-w-0"><Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {s.phone || "—"}</p>
        <p className="flex items-center gap-2 min-w-0"><MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> <span className="truncate">{s.address || "—"}</span></p>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-slate-50 border border-slate-100 p-3 text-sm mb-4">
        <Figure label={t("admin.ordersLbl")} value={String(stat?.orders ?? 0)} />
        <Figure label={t("admin.billed")} value={formatCurrency(stat?.billed ?? 0)} />
        <Figure label={t("admin.thisMonth")} value={formatCurrency(stat?.month_billed ?? 0)} />
        <Figure label={t("admin.pending")} value={formatCurrency(stat?.pending ?? 0)} warn={(stat?.pending ?? 0) > 0} />
      </dl>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <StatusBadge status={s.whatsapp_enabled ? "active" : "expired"} label={`WhatsApp: ${s.whatsapp_enabled ? t("admin.enabled") : t("admin.disabled")}`} />
        <span className="text-slate-500">
          {t("admin.lastOrder")}: {stat?.last_order_at ? new Date(stat.last_order_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—"}
        </span>
        <a href={`/shop/${encodeURIComponent(s.slug)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:text-primary-dark">
          <ExternalLink className="w-3.5 h-3.5" /> {t("share.siteOpen")}
        </a>
        <a href={`/order/${encodeURIComponent(s.slug)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:text-primary-dark">
          <ExternalLink className="w-3.5 h-3.5" /> {t("admin.orderPage")}
        </a>
      </div>
    </Card>
  );
}

function Figure({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`font-semibold tabular-nums truncate ${warn ? "text-amber-700" : "text-slate-900"}`}>{value}</dd>
    </div>
  );
}
