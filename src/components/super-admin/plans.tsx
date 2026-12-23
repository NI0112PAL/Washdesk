"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, Edit, Package, Plus, Store, Trash2 } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, EmptyState, Input, Modal, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import type { Plan } from "@/lib/types/database";

/** Super Admin: subscription plans. */
export function PlansModule() {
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
