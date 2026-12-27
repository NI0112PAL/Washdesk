"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Download, LocateFixed, MessageCircle, Pencil, Plus, Save, Shirt, Store as StoreIcon, Trash2, Truck } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, CardHeader, ConfirmDialog, EmptyState, Input, Modal, PageHeader, Select, Skeleton } from "@/components/ui";
import { NoAccess } from "@/components/ui/no-access";
import { hasPublicPages } from "@/lib/demo-data";
import { ShopLinkCard } from "@/components/orders/order-link-card";
import { GarmentIcon } from "@/components/ui/garment-icon";
import { cn, formatCurrency } from "@/lib/utils";
import { SERVICE_TYPES, type ServiceItem, type ServiceType } from "@/lib/types/database";
import { exportBackup } from "@/lib/export-backup";
import { deliverySettings, fill, mapsLink, parseLatLng, quoteDelivery, storeLocation, type DeliverySettings } from "@/lib/delivery";

type DeliveryForm = Record<Exclude<keyof DeliverySettings, "express_enabled">, string> & { express_enabled: boolean };
const toDeliveryForm = (d: DeliverySettings): DeliveryForm => ({
  base_free_km: String(d.base_free_km), free_km: String(d.free_km), min_order: String(d.min_order), per_km: String(d.per_km),
  max_km: String(d.max_km), express_enabled: d.express_enabled, express_fee: String(d.express_fee),
});

const ICONS = ["shirt", "tshirt", "trouser", "saree", "blazer", "curtain", "blanket", "bedsheet", "towel"];

export default function SettingsPage() {
  const { repo, demoMode, stores, currentStore, can, reload, org, topRole } = useApp();
  const { t, tItem, tServiceType } = useLanguage();
  const toast = useToast();

  const manageable = useMemo(() => stores.filter((s) => can("store.settings", s.id)), [stores, can]);
  const [storeId, setStoreId] = useState("");
  useEffect(() => {
    if (storeId && manageable.some((s) => s.id === storeId)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStoreId(currentStore && manageable.some((s) => s.id === currentStore.id) ? currentStore.id : manageable[0]?.id ?? "");
  }, [manageable, currentStore, storeId]);
  const store = stores.find((s) => s.id === storeId) ?? null;

  const [form, setForm] = useState({ name: "", phone: "", address: "", upi_id: "", whatsapp_provider: "AiSensy" });
  const [waKey, setWaKey] = useState("");
  const [orgName, setOrgName] = useState(org?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [dl, setDl] = useState<DeliveryForm>(() => toDeliveryForm(deliverySettings(null)));
  const [coords, setCoords] = useState("");
  const [locating, setLocating] = useState(false);
  const [savingDl, setSavingDl] = useState(false);

  useEffect(() => {
    if (!store) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm({ name: store.name, phone: store.phone, address: store.address, upi_id: store.upi_id ?? "", whatsapp_provider: store.whatsapp_provider || "AiSensy" });
    setWaKey("");
    setDl(toDeliveryForm(deliverySettings(store.delivery)));
    const at = storeLocation(store);
    setCoords(at ? `${at.lat}, ${at.lng}` : "");
  }, [store]);

  // What would be saved, with the same clean-up the server does.
  const dlRules = deliverySettings(dl);
  const shopAt = coords.trim() ? parseLatLng(coords) : null;
  const coordsBad = coords.trim() !== "" && !shopAt;
  const examples = [
    { amt: Math.max(dlRules.min_order + 51, 250), km: Math.round((dlRules.free_km + 1.4) * 10) / 10 },
    { amt: Math.max(dlRules.min_order - 49, 100), km: Math.round((dlRules.base_free_km + 0.8) * 10) / 10 },
  ].filter((e, i) => i === 0 || dlRules.min_order > e.amt);

  function takeShopLocation() {
    if (!("geolocation" in navigator)) {
      toast.error(t("dl.locationFail"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords(`${Math.round(p.coords.latitude * 1e6) / 1e6}, ${Math.round(p.coords.longitude * 1e6) / 1e6}`);
        setLocating(false);
      },
      () => {
        toast.error(t("dl.locationFail"));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function saveDelivery() {
    if (!store || coordsBad) return;
    setSavingDl(true);
    try {
      await repo.updateStore(store.id, { delivery: dlRules, lat: shopAt?.lat ?? null, lng: shopAt?.lng ?? null });
      await reload();
      toast.success(t("dl.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setSavingDl(false);
    }
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrgName(org?.name ?? "");
  }, [org]);

  const [services, setServices] = useState<ServiceItem[] | null>(null);
  const loadServices = useCallback(async () => {
    if (!storeId) return;
    setServices(await repo.listServices(storeId));
  }, [repo, storeId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setServices(null);
    void loadServices();
  }, [loadServices]);

  const [editing, setEditing] = useState<ServiceItem | "new" | null>(null);
  const [svc, setSvc] = useState({ item_name: "", service_type: "Dry Clean" as ServiceType, price: "", icon_name: "shirt" });
  const [delTarget, setDelTarget] = useState<ServiceItem | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const canServices = store ? can("services.manage", store.id) : false;

  function openService(s: ServiceItem | "new") {
    setEditing(s);
    setSvc(s === "new" ? { item_name: "", service_type: "Dry Clean", price: "", icon_name: "shirt" } : { item_name: s.item_name, service_type: s.service_type, price: String(s.price), icon_name: s.icon_name });
  }

  async function saveStore() {
    if (!store) return;
    setSaving(true);
    try {
      await repo.updateStore(store.id, { name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(), upi_id: form.upi_id.trim() || null, whatsapp_provider: form.whatsapp_provider });
      if (waKey.trim()) await repo.saveWhatsAppKey(store.id, waKey.trim());
      if (orgName.trim() && org && orgName.trim() !== org.name && topRole === "owner") await repo.renameOrg(org.id, orgName.trim());
      await reload();
      toast.success(t("settings.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setSaving(false);
    }
  }

  async function saveService() {
    const price = parseFloat(svc.price);
    if (!svc.item_name.trim() || !(price >= 0)) {
      toast.error(t("settings.errService"));
      return;
    }
    try {
      if (editing === "new") await repo.addService(storeId, { item_name: svc.item_name, service_type: svc.service_type, price, icon_name: svc.icon_name });
      else if (editing) await repo.updateService(editing.id, { item_name: svc.item_name.trim(), service_type: svc.service_type, price, icon_name: svc.icon_name });
      setEditing(null);
      await loadServices();
      toast.success(t("settings.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  async function removeService() {
    if (!delTarget) return;
    try {
      await repo.deleteService(delTarget.id);
      setDelTarget(null);
      await loadServices();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  async function downloadBackup() {
    if (!org) return;
    setBackingUp(true);
    try {
      await exportBackup({ orgId: org.id, stores, orgName: org.name });
      toast.success(t("backup.done"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBackingUp(false);
    }
  }

  async function removeKey() {
    if (!store) return;
    try {
      await repo.saveWhatsAppKey(store.id, null);
      await reload();
      toast.success(t("settings.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  if (!can("store.settings") && !can("services.manage")) return <NoAccess />;
  if (!store) return <Skeleton className="h-64 rounded-2xl" />;

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
        actions={manageable.length > 1 ? <Select aria-label={t("pos.store")} value={storeId} onChange={(e) => setStoreId(e.target.value)} options={manageable.map((s) => ({ value: s.id, label: s.name }))} wrapperClassName="min-w-56" /> : undefined}
      />

      <div className="space-y-6">
        <Card>
          <CardHeader title={t("settings.shopDetails")} icon={<StoreIcon className="w-4 h-4" />} />
          <div className="p-5 space-y-5">
            {topRole === "owner" && org && <Input label={t("settings.orgName")} value={orgName} onChange={(e) => setOrgName(e.target.value)} hint={t("settings.orgHint")} />}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label={t("settings.shopName")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input label={t("common.phone")} value={form.phone} inputMode="numeric" onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^\d+ ]/g, "") })} />
              <Input label={t("common.address")} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} wrapperClassName="md:col-span-2" />
            </div>
            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2 mb-3"><CreditCard className="w-4 h-4" /> {t("settings.paymentSettings")}</h3>
              <Input label={t("settings.upiLabel")} value={form.upi_id} onChange={(e) => setForm({ ...form, upi_id: e.target.value })} placeholder="shop@upi" hint={t("settings.upiHint")} />
            </div>
            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2 mb-3"><MessageCircle className="w-4 h-4" /> {t("settings.whatsappTitle")}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label={t("settings.whatsappKey")} type="password" autoComplete="off" value={waKey} onChange={(e) => setWaKey(e.target.value)} placeholder={store.whatsapp_enabled ? t("settings.keySaved") : t("settings.whatsappPlaceholder")} hint={t("settings.keyHint")} />
                <Input label={t("settings.provider")} value={form.whatsapp_provider} onChange={(e) => setForm({ ...form, whatsapp_provider: e.target.value })} />
              </div>
              {store.whatsapp_enabled && (
                <button onClick={removeKey} className="mt-2 text-xs text-red-600 hover:underline cursor-pointer">{t("settings.removeKey")}</button>
              )}
            </div>
            <Button onClick={saveStore} loading={saving}><Save className="w-4 h-4" /> {t("settings.saveChanges")}</Button>
          </div>
        </Card>

        {can("store.settings", store.id) && (
          <Card>
            <CardHeader title={t("dl.settingsTitle")} icon={<Truck className="w-4 h-4" />} />
            <div className="p-5 space-y-5">
              <p className="text-sm text-slate-600">{t("dl.settingsDesc")}</p>

              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">{t("dl.shopLocation")}</h3>
                <div className="flex flex-col sm:flex-row gap-2 sm:items-start">
                  <Input
                    aria-label={t("dl.coords")}
                    placeholder={t("dl.coords")}
                    value={coords}
                    onChange={(e) => setCoords(e.target.value)}
                    error={coordsBad ? t("dl.coordsInvalid") : undefined}
                    hint={shopAt ? undefined : t("dl.noLocation")}
                    wrapperClassName="flex-1"
                  />
                  <Button variant="outline" onClick={takeShopLocation} loading={locating} className="shrink-0">
                    <LocateFixed className="w-4 h-4" /> {t("dl.useHere")}
                  </Button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {t("dl.shopLocationHint")}
                  {shopAt && (
                    <>
                      {" "}
                      <a href={mapsLink(shopAt)} target="_blank" rel="noopener noreferrer" className="text-primary font-medium hover:underline">{t("dl.viewMap")}</a>
                      {" · "}
                      <button type="button" onClick={() => setCoords("")} className="text-red-600 hover:underline cursor-pointer">{t("dl.clearLocation")}</button>
                    </>
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <Input label={t("dl.baseFreeKm")} type="number" inputMode="decimal" min={0} step={0.5} value={dl.base_free_km} onChange={(e) => setDl({ ...dl, base_free_km: e.target.value })} />
                <Input label={t("dl.minOrder")} type="number" inputMode="numeric" min={0} value={dl.min_order} onChange={(e) => setDl({ ...dl, min_order: e.target.value })} />
                <Input label={t("dl.freeKm")} type="number" inputMode="decimal" min={0} step={0.5} value={dl.free_km} onChange={(e) => setDl({ ...dl, free_km: e.target.value })} />
                <Input label={t("dl.perKm")} type="number" inputMode="numeric" min={0} value={dl.per_km} onChange={(e) => setDl({ ...dl, per_km: e.target.value })} />
                <Input label={t("dl.maxKm")} type="number" inputMode="decimal" min={1} value={dl.max_km} onChange={(e) => setDl({ ...dl, max_km: e.target.value })} />
              </div>

              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2.5 h-11 text-sm font-medium text-slate-700 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-primary" checked={dl.express_enabled} onChange={(e) => setDl({ ...dl, express_enabled: e.target.checked })} />
                  {t("dl.fastOffer")}
                </label>
                {dl.express_enabled && (
                  <Input label={t("dl.fastFee")} type="number" inputMode="numeric" min={0} value={dl.express_fee} onChange={(e) => setDl({ ...dl, express_fee: e.target.value })} wrapperClassName="w-44" />
                )}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm">
                <p className="font-semibold text-slate-800 mb-2">{t("dl.examples")}</p>
                <ul className="space-y-1 text-slate-600">
                  {examples.map((e) => {
                    const q = quoteDelivery(dlRules, { subtotal: e.amt, km: e.km, express: false });
                    return (
                      <li key={`${e.amt}-${e.km}`} className="flex justify-between gap-3">
                        <span>{fill(t("dl.exampleRow"), { amt: formatCurrency(e.amt), km: e.km })}</span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {q.delivery_fee === null ? t("dl.shopConfirms") : q.delivery_fee === 0 ? t("dl.free") : `${formatCurrency(q.delivery_fee)} (${fill(t("dl.extraKm"), { n: q.extra_km, amt: formatCurrency(dlRules.per_km) })})`}
                        </span>
                      </li>
                    );
                  })}
                  {dlRules.express_enabled && dlRules.express_fee > 0 && (
                    <li className="flex justify-between gap-3"><span>{t("dl.fast")}</span><span className="font-semibold text-slate-900 tabular-nums">+ {formatCurrency(dlRules.express_fee)}</span></li>
                  )}
                </ul>
              </div>

              <Button onClick={saveDelivery} loading={savingDl} disabled={coordsBad}><Save className="w-4 h-4" /> {t("settings.saveChanges")}</Button>
            </div>
          </Card>
        )}

        {hasPublicPages(store.slug, demoMode) && (
          <>
            <ShopLinkCard kind="site" slug={store.slug} phone={store.phone} />
            <ShopLinkCard kind="order" slug={store.slug} phone={store.phone} />
          </>
        )}

        {org && (
          <Card>
            <CardHeader title={t("backup.title")} icon={<Download className="w-4 h-4" />} />
            <div className="p-5 space-y-3">
              <p className="text-sm text-slate-600">{t("backup.desc")}</p>
              <Button variant="outline" onClick={downloadBackup} loading={backingUp}>
                <Download className="w-4 h-4" /> {t("backup.btn")}
              </Button>
            </div>
          </Card>
        )}

        <Card>
          <CardHeader
            title={`${t("settings.rateList")} · ${store.name}`}
            icon={<Shirt className="w-4 h-4" />}
            action={canServices ? <Button size="sm" onClick={() => openService("new")}><Plus className="w-4 h-4" /> {t("settings.addItem")}</Button> : undefined}
          />
          {services === null ? (
            <div className="p-5"><Skeleton className="h-32" /></div>
          ) : services.length === 0 ? (
            <EmptyState icon={<Shirt className="w-8 h-8" />} title={t("settings.noServices")} description={t("settings.noServicesDesc")} />
          ) : (
            <div className="divide-y divide-slate-100">
              {SERVICE_TYPES.map((type) => {
                const rows = services.filter((s) => s.service_type === type);
                if (!rows.length) return null;
                return (
                  <div key={type} className="p-5">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">{tServiceType(type)}</h3>
                    <ul className="grid gap-2">
                      {rows.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-3 py-2 px-3 bg-slate-50 rounded-xl">
                          <span className="flex items-center gap-2.5 min-w-0">
                            <GarmentIcon name={s.item_name} iconName={s.icon_name} className="w-5 h-5" />
                            <span className="text-sm font-medium text-slate-800 truncate">{tItem(s.item_name)}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="text-sm font-semibold text-primary tabular-nums mr-1">{formatCurrency(s.price)}</span>
                            {canServices && (
                              <>
                                <button onClick={() => openService(s)} aria-label="Edit" className="p-1.5 rounded-lg hover:bg-white text-slate-400 hover:text-slate-800 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                                <button onClick={() => setDelTarget(s)} aria-label="Delete" className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                              </>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? t("settings.addServiceTitle") : t("settings.editServiceTitle")}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setEditing(null)}>{t("common.cancel")}</Button>
            <Button className="flex-1" onClick={saveService}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label={t("settings.itemName")} value={svc.item_name} onChange={(e) => setSvc({ ...svc, item_name: e.target.value })} placeholder={t("settings.itemPlaceholder")} autoFocus />
          <div>
            <p className="text-sm font-medium text-slate-700 mb-1.5">{t("settings.serviceType")}</p>
            <div className="flex gap-2 flex-wrap">
              {SERVICE_TYPES.map((type) => (
                <button key={type} type="button" onClick={() => setSvc({ ...svc, service_type: type })} className={cn("px-3 h-9 text-sm font-medium rounded-lg cursor-pointer", svc.service_type === type ? "bg-primary text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
                  {tServiceType(type)}
                </button>
              ))}
            </div>
          </div>
          <Input label={t("settings.priceLabel")} type="number" inputMode="decimal" min={0} value={svc.price} onChange={(e) => setSvc({ ...svc, price: e.target.value })} placeholder="80" />
          <div>
            <p className="text-sm font-medium text-slate-700 mb-1.5">{t("settings.icon")}</p>
            <div className="flex gap-2 flex-wrap">
              {ICONS.map((ic) => (
                <button key={ic} type="button" onClick={() => setSvc({ ...svc, icon_name: ic })} aria-label={ic} className={cn("w-11 h-11 rounded-xl border-2 flex items-center justify-center cursor-pointer", svc.icon_name === ic ? "border-primary bg-primary/5" : "border-slate-200 hover:border-slate-300")}>
                  <GarmentIcon name={ic} iconName={ic} className="w-6 h-6" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={removeService} danger title={t("settings.deleteTitle")} message={t("settings.deleteMsg")} confirmLabel={t("common.delete")} cancelLabel={t("common.cancel")} />
    </div>
  );
}
