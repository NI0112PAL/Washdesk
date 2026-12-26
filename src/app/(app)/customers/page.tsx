"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MessageCircle, Phone, Search, Users } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Avatar, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui";
import { NoAccess } from "@/components/ui/no-access";
import { BirthdayTag } from "@/components/customers/birthdays";
import { formatCurrency, formatDate, formatDateShort, getWhatsAppUrl } from "@/lib/utils";
import type { CustomerSummary } from "@/lib/data/types";

const PAGE = 20;

export default function CustomersPage() {
  const { repo, org, can } = useApp();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: CustomerSummary[]; total: number } | null>(null);

  useEffect(() => {
    const id = setTimeout(() => { setDebounced(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const load = useCallback(async () => {
    if (!org) return;
    setData(await repo.listCustomers(org.id, debounced, PAGE, (page - 1) * PAGE));
  }, [repo, org, debounced, page]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!can("customers.view")) return <NoAccess />;
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));

  return (
    <>
      <PageHeader title={t("nav.customers")} subtitle={t("cust.subtitle")} />
      <div className="relative mb-4 max-w-xl">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("cust.search")} aria-label={t("cust.search")} className="w-full h-11 pl-10 pr-4 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary" />
      </div>

      {!data ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
      ) : data.rows.length === 0 ? (
        <Card><EmptyState icon={<Users className="w-8 h-8" />} title={t("cust.none")} description={t("cust.noneDesc")} /></Card>
      ) : (
        <Card className="divide-y divide-slate-100 overflow-hidden">
          {data.rows.map((r) => {
            const actions = (
              <>
                <a href={`tel:${r.customer.phone}`} aria-label="Call"><Button variant="ghost" size="sm" className="px-2.5"><Phone className="w-4 h-4" /></Button></a>
                <a href={getWhatsAppUrl(r.customer.phone, "")} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Button variant="ghost" size="sm" className="px-2.5 text-emerald-700"><MessageCircle className="w-4 h-4" /></Button></a>
                {can("orders.view") && <Link href={`/orders?q=${r.customer.phone}`}><Button variant="outline" size="sm">{t("nav.orders")}</Button></Link>}
              </>
            );
            return (
              <div key={r.customer.id} className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/60">
                <div className="flex items-center gap-3 sm:gap-4">
                  <Avatar name={r.customer.name} />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="truncate">{r.customer.name}</span> <BirthdayTag dob={r.customer.dob} /></p>
                    <p className="text-xs text-slate-500 truncate">{r.customer.phone}{r.customer.dob ? ` · 🎂 ${formatDateShort(r.customer.dob)}` : ""}{r.customer.address ? ` · ${r.customer.address}` : ""}</p>
                  </div>
                  <div className="hidden sm:block text-right text-xs text-slate-500 w-28">
                    <p><span className="font-semibold text-slate-800">{r.orders_count}</span> {t("orders.title").toLowerCase()}</p>
                    {r.last_order_at && <p>{formatDate(r.last_order_at).split(",")[0]}</p>}
                  </div>
                  <div className="text-right shrink-0 sm:w-24">
                    <p className="text-sm font-semibold tabular-nums">{formatCurrency(r.total_spent)}</p>
                    {r.dues > 0 ? <p className="text-xs text-red-600 font-medium tabular-nums">{t("common.due")} {formatCurrency(r.dues)}</p> : <p className="text-xs text-slate-400">{t("cust.spent")}</p>}
                  </div>
                  <div className="hidden sm:flex gap-1 shrink-0">{actions}</div>
                </div>
                {/* Phones: actions move under the name so nothing is squeezed */}
                <div className="flex sm:hidden flex-wrap gap-1 mt-2 pl-12">{actions}</div>
              </div>
            );
          })}
        </Card>
      )}

      {data && pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-slate-500">{t("common.page")} {page} / {pages} · {data.total}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="w-4 h-4" /></Button>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="w-4 h-4" /></Button>
          </div>
        </div>
      )}
    </>
  );
}
