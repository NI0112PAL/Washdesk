"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, CalendarPlus, Edit, Lock, Plus, Store, Unlock } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, EmptyState, Input, Modal, PageHeader, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import type { OrgSummary } from "@/lib/data/types";

const in30 = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);
const isExpired = (o: OrgSummary) => o.subscription_status === "expired" || o.valid_till < today();

export default function SuperAdminPage() {
  const { repo, isSuperAdmin } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [orgs, setOrgs] = useState<OrgSummary[] | null>(null);
  const [edit, setEdit] = useState<OrgSummary | null>(null);
  const [create, setCreate] = useState(false);
  const [form, setForm] = useState({ name: "", plan: "standard", status: "active" as "active" | "expired", validTill: in30(), ownerEmail: "", storeName: "", phone: "", address: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => setOrgs(await repo.adminListOrgs()), [repo]);
  useEffect(() => {
    if (isSuperAdmin) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void load();
    }
  }, [load, isSuperAdmin]);

  function openEdit(o: OrgSummary) {
    setEdit(o);
    setForm((f) => ({ ...f, name: o.name, plan: o.plan, status: o.subscription_status, validTill: o.valid_till }));
  }
  function openCreate() {
    setCreate(true);
    setForm({ name: "", plan: "standard", status: "active", validTill: in30(), ownerEmail: "", storeName: "", phone: "", address: "" });
  }
  const close = () => {
    setEdit(null);
    setCreate(false);
  };

  async function save() {
    setBusy(true);
    try {
      if (edit) await repo.adminUpdateOrg(edit.id, { name: form.name, plan: form.plan, status: form.status, validTill: form.validTill });
      else await repo.adminCreateOrg({ name: form.name, ownerEmail: form.ownerEmail, storeName: form.storeName, phone: form.phone, address: form.address, validTill: form.validTill });
      close();
      await load();
      toast.success(t("settings.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function quick(o: OrgSummary, patch: { status?: "active" | "expired"; validTill?: string }) {
    try {
      await repo.adminUpdateOrg(o.id, { name: o.name, plan: o.plan, status: patch.status ?? o.subscription_status, validTill: patch.validTill ?? o.valid_till });
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  const extend = (o: OrgSummary) => {
    const base = o.valid_till > today() ? new Date(o.valid_till) : new Date();
    base.setDate(base.getDate() + 30);
    return quick(o, { status: "active", validTill: base.toISOString().slice(0, 10) });
  };

  const active = orgs?.filter((o) => !isExpired(o)).length ?? 0;

  return (
    <>
      <PageHeader title={t("admin.title")} subtitle={t("admin.subtitle")} actions={<Button onClick={openCreate}><Plus className="w-4 h-4" /> {t("admin.newOrg")}</Button>} />
      <div className="grid grid-cols-3 gap-3 mb-6">
        <StatCard label={t("admin.totalOrgs")} value={orgs?.length ?? "…"} icon={<Building2 className="w-5 h-5" />} />
        <StatCard label={t("admin.active")} value={active} icon={<Unlock className="w-5 h-5" />} tone="emerald" />
        <StatCard label={t("admin.expired")} value={(orgs?.length ?? 0) - active} icon={<Lock className="w-5 h-5" />} tone="red" />
      </div>

      {!orgs ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : orgs.length === 0 ? (
        <Card><EmptyState icon={<Building2 className="w-8 h-8" />} title={t("admin.noOrgs")} action={<Button onClick={openCreate}><Plus className="w-4 h-4" /> {t("admin.newOrg")}</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {orgs.map((o) => (
            <Card key={o.id} className="p-5">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 truncate">{o.name}</h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><Store className="w-3 h-3" /> {o.store_count} · {o.plan}</p>
                </div>
                <StatusBadge status={isExpired(o) ? "expired" : "active"} label={isExpired(o) ? t("admin.expired") : t("admin.active")} />
              </div>
              <p className="text-sm text-slate-500 mb-4">{t("admin.validTill")} <span className="font-medium text-slate-800">{o.valid_till}</span></p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => openEdit(o)}><Edit className="w-3.5 h-3.5" /> {t("common.edit")}</Button>
                <Button size="sm" variant="outline" onClick={() => extend(o)}><CalendarPlus className="w-3.5 h-3.5" /> +30d</Button>
                <Button size="sm" variant={o.subscription_status === "active" ? "destructive" : "success"} onClick={() => quick(o, { status: o.subscription_status === "active" ? "expired" : "active" })}>
                  {o.subscription_status === "active" ? <><Lock className="w-3.5 h-3.5" /> {t("admin.lock")}</> : <><Unlock className="w-3.5 h-3.5" /> {t("admin.activate")}</>}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!edit || create}
        onClose={close}
        title={edit ? t("admin.editOrg") : t("admin.newOrg")}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={close}>{t("common.cancel")}</Button>
            <Button className="flex-1" loading={busy} onClick={save} disabled={!form.name.trim() || (create && !form.ownerEmail.includes("@"))}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label={t("onb.orgName")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          {create ? (
            <>
              <Input label={t("admin.ownerEmail")} type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} hint={t("admin.ownerHint")} />
              <Input label={t("onb.storeName")} value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label={t("common.phone")} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                <Input label={t("common.address")} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
            </>
          ) : (
            <Input label={t("admin.plan")} value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })} />
          )}
          <Input label={t("admin.validTill")} type="date" value={form.validTill} onChange={(e) => setForm({ ...form, validTill: e.target.value })} />
        </div>
      </Modal>
    </>
  );
}
