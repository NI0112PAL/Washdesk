"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AtSign, Building2, CalendarPlus, Check, Copy, CreditCard, Download, Edit, Lock, KeyRound, Mail, MapPin, MessageCircle, Phone, Plus,
  Smartphone, Store, Trash2, Unlock, Package, Eye, EyeOff,
} from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, EmptyState, Input, Modal, PageHeader, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import type { OrgSummary } from "@/lib/data/types";
import type { AdminStore, Plan } from "@/lib/types/database";
import { exportAdminBackup } from "@/lib/export-backup";

const in30 = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

type LoginKind = "email" | "mobile" | "username";
const EMPTY_FORM = { name: "", plan: "standard", status: "active" as "active" | "expired", validTill: in30(), ownerName: "", loginKind: "mobile" as LoginKind, loginId: "", password: "", storeName: "", phone: "", address: "" };
type Creds = { loginId: string; password: string; kind: LoginKind; result: "created" | "linked" | "invited" };

/** 10 characters without look-alikes (0/O, 1/l/I), easy to read out on the phone. */
function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const out: string[] = [];
  const buf = new Uint8Array(1);
  while (out.length < 10) {
    crypto.getRandomValues(buf);
    if (buf[0] < 224) out.push(chars[buf[0] % chars.length]);
  }
  return out.join("");
}

function loginIdError(kind: LoginKind, v: string): boolean {
  const s = v.trim().toLowerCase();
  if (kind === "email") return !/^\S+@\S+\.\S+$/.test(s);
  if (kind === "mobile") return !/^[6-9]\d{9}$/.test(s.replace(/[\s\-()+]/g, "").slice(-10));
  return !/^(?=.*[a-z])[a-z0-9][a-z0-9._]{2,29}$/.test(s);
}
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
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [creds, setCreds] = useState<Creds | null>(null);

  const load = useCallback(async () => setOrgs(await repo.adminListOrgs()), [repo]);
  useEffect(() => { void load(); }, [load]);

  function openEdit(o: OrgSummary) {
    setEdit(o);
    setForm((f) => ({ ...f, name: o.name, plan: o.plan, status: o.subscription_status, validTill: o.valid_till }));
  }
  function openCreate() {
    setCreate(true);
    setShowPw(true);
    setForm({ ...EMPTY_FORM, validTill: in30(), password: generatePassword() });
  }
  const close = () => { setEdit(null); setCreate(false); };

  const pwRequired = form.loginKind !== "email";
  const createInvalid =
    loginIdError(form.loginKind, form.loginId) ||
    (pwRequired && !form.password) ||
    (form.password.length > 0 && form.password.length < 6);

  async function save() {
    setBusy(true);
    try {
      if (edit) {
        await repo.adminUpdateOrg(edit.id, { name: form.name, plan: form.plan, status: form.status, validTill: form.validTill });
        toast.success(t("settings.saved"));
      } else {
        const loginId = form.loginId.trim().toLowerCase();
        const result = await repo.adminCreateOrg({
          name: form.name, ownerName: form.ownerName, ownerLoginId: loginId, ownerPassword: form.password,
          storeName: form.storeName, phone: form.phone, address: form.address, validTill: form.validTill,
        });
        setCreds({ loginId, password: form.password, kind: form.loginKind, result });
      }
      close();
      await load();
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
            <Button className="flex-1" loading={busy} onClick={save} disabled={!form.name.trim() || (create && createInvalid)}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label={t("onb.orgName")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          {create ? (
            <>
              <div className="rounded-xl border border-slate-200 p-3 space-y-3">
                <p className="text-sm font-semibold text-slate-800">{t("admin.ownerSection")}</p>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg" role="tablist" aria-label={t("admin.loginBy")}>
                  {(["mobile", "email", "username"] as LoginKind[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={form.loginKind === k}
                      onClick={() => setForm({ ...form, loginKind: k, loginId: "" })}
                      className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${form.loginKind === k ? "bg-white text-primary shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                    >
                      {k === "mobile" ? <Smartphone className="w-3.5 h-3.5" /> : k === "email" ? <Mail className="w-3.5 h-3.5" /> : <AtSign className="w-3.5 h-3.5" />}
                      {t(k === "mobile" ? "admin.byMobile" : k === "email" ? "admin.byEmail" : "admin.byUsername")}
                    </button>
                  ))}
                </div>
                <Input label={t("admin.ownerName")} value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
                <Input
                  label={t(form.loginKind === "mobile" ? "admin.byMobile" : form.loginKind === "email" ? "admin.byEmail" : "admin.byUsername")}
                  type={form.loginKind === "email" ? "email" : form.loginKind === "mobile" ? "tel" : "text"}
                  inputMode={form.loginKind === "mobile" ? "numeric" : undefined}
                  autoCapitalize="none"
                  placeholder={form.loginKind === "mobile" ? "98765 43210" : form.loginKind === "email" ? "owner@gmail.com" : "ravi.laundry"}
                  value={form.loginId}
                  onChange={(e) => setForm({ ...form, loginId: e.target.value })}
                  error={form.loginId && loginIdError(form.loginKind, form.loginId) ? t(form.loginKind === "mobile" ? "admin.mobileHint" : form.loginKind === "email" ? "admin.emailInvalid" : "admin.usernameHint") : undefined}
                  hint={form.loginKind === "username" ? t("admin.usernameHint") : form.loginKind === "email" ? t("admin.emailGoogleHint") : undefined}
                />
                <div>
                  <div className="flex items-end gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Input
                        label={t("login.password")}
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        className="pr-10 font-mono"
                      />
                      <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute right-3 top-[34px] text-slate-400 hover:text-slate-700 cursor-pointer">
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <Button type="button" variant="outline" onClick={() => { setForm({ ...form, password: generatePassword() }); setShowPw(true); }}>
                      <KeyRound className="w-4 h-4" /> {t("admin.generate")}
                    </Button>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {form.password && form.password.length < 6 ? t("login.passwordHint") : form.loginKind === "email" ? t("admin.passwordEmailHint") : t("admin.passwordHint")}
                  </p>
                </div>
              </div>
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

      {creds && <CredentialsModal creds={creds} onClose={() => setCreds(null)} />}
    </>
  );
}

/** Shown once after creating a business, so the super admin can hand the login over. */
function CredentialsModal({ creds, onClose }: { creds: Creds; onClose: () => void }) {
  const { t } = useLanguage();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const loginUrl = `${window.location.origin}/login`;
  const hasPassword = creds.result === "created";
  const text = [
    t("admin.waMsg"),
    `${t("admin.loginPage")}: ${loginUrl}`,
    `${t("admin.loginIdLabel")}: ${creds.loginId}`,
    ...(hasPassword ? [`${t("login.password")}: ${creds.password}`] : []),
  ].join("\n");
  const phone = creds.kind === "mobile" ? creds.loginId.replace(/\D/g, "").slice(-10) : "";
  const waUrl = `https://wa.me/${phone ? "91" + phone : ""}?text=${encodeURIComponent(text)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(t("admin.copied"));
    } catch {
      toast.error(t("common.error"));
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={hasPassword ? t("admin.credsTitle") : t("admin.newOrg")}
      footer={<Button className="flex-1" onClick={onClose}>{t("admin.done")}</Button>}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {creds.result === "created" ? t("admin.credsDesc") : creds.result === "linked" ? t("admin.linkedMsg") : t("admin.invitedMsg")}
        </p>
        <dl className="rounded-xl bg-slate-50 border border-slate-200 divide-y divide-slate-200 text-sm">
          <div className="flex justify-between gap-3 px-4 py-2.5">
            <dt className="text-slate-500">{t("admin.loginPage")}</dt>
            <dd className="font-medium text-slate-900 truncate">{loginUrl}</dd>
          </div>
          <div className="flex justify-between gap-3 px-4 py-2.5">
            <dt className="text-slate-500">{t("admin.loginIdLabel")}</dt>
            <dd className="font-mono font-semibold text-slate-900 truncate">{creds.loginId}</dd>
          </div>
          {hasPassword && (
            <div className="flex justify-between gap-3 px-4 py-2.5">
              <dt className="text-slate-500">{t("login.password")}</dt>
              <dd className="font-mono font-semibold text-slate-900">{creds.password}</dd>
            </div>
          )}
        </dl>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button variant="outline" onClick={copy}>
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {t("admin.copy")}
          </Button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
          >
            <MessageCircle className="w-4 h-4" /> {t("admin.shareWa")}
          </a>
        </div>
      </div>
    </Modal>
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
