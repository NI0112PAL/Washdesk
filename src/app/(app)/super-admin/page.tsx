"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2, CalendarPlus, CreditCard, Download, Edit, Lock, MapPin, Phone, Plus,
  Store, Trash2, Unlock, Package, Eye,
} from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, EmptyState, Input, Modal, PageHeader, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import type { OrgSummary } from "@/lib/data/types";
import type { AdminStore, Plan } from "@/lib/types/database";
import { exportAdminBackup } from "@/lib/export-backup";

const in30 = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);
const isExpired = (o: OrgSummary) => o.subscription_status === "expired" || o.valid_till < today();

type Tab = "orgs" | "stores" | "plans";

export default function SuperAdminPage() {
  const { repo, isSuperAdmin } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("orgs");

  if (!isSuperAdmin) return null;

  return (
    <>
      <PageHeader
        title={t("admin.title")}
        subtitle={t("admin.subtitle")}
      />
      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit">
        {(["orgs", "stores", "plans"] as Tab[]).map((t_) => (
          <button
            key={t_}
            onClick={() => setTab(t_)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              tab === t_ ? "bg-white text-primary shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t_ === "orgs" ? t("admin.tabOrgs") : t_ === "stores" ? t("admin.tabStores") : t("admin.tabPlans")}
          </button>
        ))}
      </div>

      {tab === "orgs" && <OrgsTab />}
      {tab === "stores" && <StoresTab />}
      {tab === "plans" && <PlansTab />}
    </>
  );
}

/* ========================== ORGANIZATIONS TAB ========================== */
function OrgsTab() {
  const { repo } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [orgs, setOrgs] = useState<OrgSummary[] | null>(null);
  const [edit, setEdit] = useState<OrgSummary | null>(null);
  const [create, setCreate] = useState(false);
  const [form, setForm] = useState({ name: "", plan: "standard", status: "active" as "active" | "expired", validTill: in30(), ownerEmail: "", storeName: "", phone: "", address: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => setOrgs(await repo.adminListOrgs()), [repo]);
  useEffect(() => { void load(); }, [load]);

  function openEdit(o: OrgSummary) {
    setEdit(o);
    setForm((f) => ({ ...f, name: o.name, plan: o.plan, status: o.subscription_status, validTill: o.valid_till }));
  }
  function openCreate() {
    setCreate(true);
    setForm({ name: "", plan: "standard", status: "active", validTill: in30(), ownerEmail: "", storeName: "", phone: "", address: "" });
  }
  const close = () => { setEdit(null); setCreate(false); };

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
      <div className="flex justify-end mb-4">
        <Button onClick={openCreate}><Plus className="w-4 h-4" /> {t("admin.newOrg")}</Button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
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
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><Store className="w-3 h-3" /> {o.store_count} stores · {o.plan}</p>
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

/* ========================== ALL STORES TAB ========================== */
function StoresTab() {
  const { t } = useLanguage();
  const toast = useToast();
  const [stores, setStores] = useState<AdminStore[] | null>(null);
  const [search, setSearch] = useState("");
  const [backingUp, setBackingUp] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/data/admin/stores");
    const j = await res.json();
    setStores(j.stores ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const filtered = stores?.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.org_name.toLowerCase().includes(q) || s.phone.includes(q) || s.address.toLowerCase().includes(q);
  });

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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        <StatCard label={t("admin.totalStores")} value={stores?.length ?? "…"} icon={<Store className="w-5 h-5" />} />
        <StatCard label={t("admin.totalOrgs")} value={stores ? new Set(stores.map((s) => s.org_id)).size : "…"} icon={<Building2 className="w-5 h-5" />} />
      </div>
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-1"><Input placeholder="Search stores..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Button variant="outline" onClick={downloadBackup} loading={backingUp} disabled={!stores?.length}>
          <Download className="w-4 h-4" /> {t("backup.btn")}
        </Button>
      </div>

      {!stores ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : (filtered?.length ?? 0) === 0 ? (
        <Card><EmptyState icon={<Store className="w-8 h-8" />} title={t("admin.noStores")} /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered!.map((s) => (
            <Card key={s.id} className="p-5">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 truncate">{s.name}</h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <Building2 className="w-3 h-3" /> {s.org_name}
                  </p>
                </div>
                {s.code && <span className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded">{s.code}</span>}
              </div>
              <div className="space-y-1.5 text-sm text-slate-600 mb-3">
                <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-slate-400" /> {s.phone || "—"}</p>
                <p className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-slate-400" /> {s.address || "—"}</p>
                <p className="flex items-center gap-2">
                  <Eye className="w-3.5 h-3.5 text-slate-400" /> /{s.slug}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <StatusBadge
                  status={s.whatsapp_enabled ? "active" : "expired"}
                  label={`WhatsApp: ${s.whatsapp_enabled ? t("admin.enabled") : t("admin.disabled")}`}
                />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

/* ========================== PLANS TAB ========================== */
function PlansTab() {
  const { t } = useLanguage();
  const toast = useToast();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [edit, setEdit] = useState<Plan | null>(null);
  const [create, setCreate] = useState(false);
  const [form, setForm] = useState({ name: "", price: 0, duration_days: 30, max_stores: 1, max_orders_per_month: 500, features: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/data/admin/plans");
    const j = await res.json();
    setPlans(j.plans ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  function openEdit(p: Plan) {
    setEdit(p);
    setForm({ name: p.name, price: p.price, duration_days: p.duration_days, max_stores: p.max_stores, max_orders_per_month: p.max_orders_per_month, features: p.features.join(", ") });
  }
  function openCreate() {
    setCreate(true);
    setForm({ name: "", price: 0, duration_days: 30, max_stores: 1, max_orders_per_month: 500, features: "" });
  }
  const close = () => { setEdit(null); setCreate(false); };

  async function save() {
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        price: Number(form.price),
        duration_days: Number(form.duration_days),
        max_stores: Number(form.max_stores),
        max_orders_per_month: Number(form.max_orders_per_month),
        features: form.features.split(",").map((f) => f.trim()).filter(Boolean),
      };
      if (edit) {
        await fetch("/api/data/admin/plans", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: edit.id, ...payload }),
        });
      } else {
        const res = await fetch("/api/data/admin/plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || "Failed");
      }
      close();
      await load();
      toast.success(t("settings.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function deletePlan(p: Plan) {
    if (!confirm(t("admin.deleteConfirm"))) return;
    try {
      await fetch(`/api/data/admin/plans?id=${p.id}`, { method: "DELETE" });
      await load();
      toast.success("Plan deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <StatCard label={t("admin.totalPlans")} value={plans?.length ?? "…"} icon={<CreditCard className="w-5 h-5" />} />
        <Button onClick={openCreate}><Plus className="w-4 h-4" /> {t("admin.newPlan")}</Button>
      </div>

      {!plans ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : plans.length === 0 ? (
        <Card><EmptyState icon={<Package className="w-8 h-8" />} title={t("admin.noPlans")} action={<Button onClick={openCreate}><Plus className="w-4 h-4" /> {t("admin.newPlan")}</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.map((p) => (
            <Card key={p.id} className="p-5">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-semibold text-slate-900 text-lg">{p.name}</h3>
                  <p className="text-2xl font-bold text-primary mt-1">₹{p.price}<span className="text-sm font-normal text-slate-500">/{p.duration_days}d</span></p>
                </div>
                <StatusBadge status={p.is_active ? "active" : "expired"} label={p.is_active ? t("admin.active") : t("admin.disabled")} />
              </div>
              <div className="space-y-2 text-sm text-slate-600 mb-4">
                <p className="flex items-center gap-2"><Store className="w-3.5 h-3.5 text-slate-400" /> Max {p.max_stores} stores</p>
                <p className="flex items-center gap-2"><Package className="w-3.5 h-3.5 text-slate-400" /> Max {p.max_orders_per_month} orders/month</p>
                {p.features.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {p.features.map((f) => (
                      <span key={f} className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">{f}</span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => openEdit(p)}><Edit className="w-3.5 h-3.5" /> {t("common.edit")}</Button>
                <Button size="sm" variant="destructive" onClick={() => deletePlan(p)}><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!edit || create}
        onClose={close}
        title={edit ? t("admin.editPlan") : t("admin.newPlan")}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={close}>{t("common.cancel")}</Button>
            <Button className="flex-1" loading={busy} onClick={save} disabled={!form.name.trim()}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label={t("admin.planName")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus placeholder="e.g., Basic, Pro, Enterprise" />
          <div className="grid grid-cols-2 gap-3">
            <Input label={t("admin.price")} type="number" value={String(form.price)} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
            <Input label={t("admin.duration")} type="number" value={String(form.duration_days)} onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label={t("admin.maxStores")} type="number" value={String(form.max_stores)} onChange={(e) => setForm({ ...form, max_stores: Number(e.target.value) })} />
            <Input label={t("admin.maxOrders")} type="number" value={String(form.max_orders_per_month)} onChange={(e) => setForm({ ...form, max_orders_per_month: Number(e.target.value) })} />
          </div>
          <Input label={t("admin.features")} value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} placeholder="WhatsApp, Reports, Multi-store" />
        </div>
      </Modal>
    </>
  );
}
