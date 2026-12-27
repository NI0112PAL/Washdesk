"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ExternalLink, Globe, MapPin, Phone, Plus, Settings } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, EmptyState, Input, Modal, PageHeader, Select } from "@/components/ui";
import { hasPublicPages } from "@/lib/demo-data";
import { NoAccess } from "@/components/ui/no-access";

export default function StoresPage() {
  const { repo, demoMode, org, stores, can, reload, setActiveStoreId } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", address: "", copyFrom: "" });
  const [busy, setBusy] = useState(false);

  if (!can("stores.manage") || !org) return <NoAccess />;

  async function create() {
    if (!org) return;
    setBusy(true);
    try {
      const id = await repo.createStore({ orgId: org.id, name: form.name, phone: form.phone, address: form.address, copyFrom: form.copyFrom || undefined });
      await reload();
      setActiveStoreId(id);
      setOpen(false);
      setForm({ name: "", phone: "", address: "", copyFrom: "" });
      toast.success(t("stores.created"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t("nav.stores")} subtitle={t("stores.subtitle")} actions={<Button onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> {t("stores.add")}</Button>} />
      {stores.length === 0 ? (
        <Card><EmptyState icon={<Building2 className="w-8 h-8" />} title={t("stores.none")} /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {stores.map((s) => (
            <Card key={s.id} className="p-5 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 truncate">{s.name}</h3>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">{s.code} · /{s.slug}</p>
                </div>
                {s.whatsapp_enabled && <span className="text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">WhatsApp</span>}
              </div>
              <div className="mt-3 space-y-1.5 text-sm text-slate-500 flex-1">
                <p className="flex items-start gap-2"><MapPin className="w-4 h-4 mt-0.5 shrink-0" /> {s.address || "—"}</p>
                <p className="flex items-center gap-2"><Phone className="w-4 h-4 shrink-0" /> {s.phone || "—"}</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { setActiveStoreId(s.id); router.push("/settings"); }}><Settings className="w-4 h-4" /> {t("nav.settings")}</Button>
                {hasPublicPages(s.slug, demoMode) && (
                  <a href={`/shop/${encodeURIComponent(s.slug)}`} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline"><Globe className="w-4 h-4" /> {t("share.siteOpen")}</Button>
                  </a>
                )}
                <Button size="sm" variant="ghost" onClick={() => { setActiveStoreId(s.id); router.push("/dashboard"); }}><ExternalLink className="w-4 h-4" /> {t("stores.open")}</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-400 mt-6">{t("stores.teamHint")} <Link href="/team" className="text-primary font-medium">{t("nav.team")}</Link></p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("stores.add")}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button className="flex-1" loading={busy} onClick={create} disabled={form.name.trim().length < 2}>{t("stores.create")}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label={t("settings.shopName")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="SparkClean — Saket" autoFocus />
          <Input label={t("common.phone")} value={form.phone} inputMode="numeric" onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} />
          <Input label={t("common.address")} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <Select label={t("stores.copyRates")} value={form.copyFrom} onChange={(e) => setForm({ ...form, copyFrom: e.target.value })} options={[{ value: "", label: t("stores.defaultRates") }, ...stores.map((s) => ({ value: s.id, label: s.name }))]} />
        </div>
      </Modal>
    </>
  );
}
