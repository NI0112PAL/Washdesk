"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, Camera, CheckCircle, Home, Inbox, Lock, MapPin, MessageCircle, Minus, Plus, Printer, Search, ShoppingBag, Store as StoreIcon, StickyNote, Trash2, Truck, UserPlus, X, Zap } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, CardHeader, EmptyState, Input, Modal, Select, Skeleton, Spinner, Textarea } from "@/components/ui";
import { NoAccess } from "@/components/ui/no-access";
import { GarmentIcon } from "@/components/ui/garment-icon";
import { PhotoGrid } from "@/components/ui/photos";
import { BirthdayTag } from "@/components/customers/birthdays";
import { addDays, birthdayIn, cleanDob, todayIST } from "@/lib/dates";
import { cn, formatCurrency, formatDateShort, generateOrderDisplay } from "@/lib/utils";
import { SERVICE_TYPES, type Customer, type OrderRequest, type PaymentMethod, type ServiceItem } from "@/lib/types/database";
import type { TranslationKey } from "@/lib/i18n/translations";
import { deliverySettings, fill, mapsLink, quoteDelivery } from "@/lib/delivery";

interface CartLine { service: ServiceItem; qty: number; notes: string }

function toLocalInput(d: Date) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function inHours(h: number) {
  return toLocalInput(new Date(Date.now() + h * 3600 * 1000));
}

/** The day the customer asked for, at 6 pm, or in two hours when that has passed. */
function onDay(day: string) {
  const soonest = inHours(2);
  return `${day}T18:00` > soonest ? `${day}T18:00` : soonest;
}

const PRESETS: { key: TranslationKey; hours: number }[] = [
  { key: "pos.deliverSameDay", hours: 8 },
  { key: "pos.deliverTomorrow", hours: 24 },
  { key: "pos.deliver2Days", hours: 48 },
  { key: "pos.deliver3Days", hours: 72 },
];

export default function NewOrderPage() {
  const { repo, org, stores, can, locked, currentStore } = useApp();
  const { t, tItem, tServiceType } = useLanguage();
  const toast = useToast();

  const creatable = useMemo(() => stores.filter((s) => can("orders.create", s.id)), [stores, can]);
  const [storeId, setStoreId] = useState("");
  useEffect(() => {
    if (storeId && creatable.some((s) => s.id === storeId)) return;
    const pick = currentStore && creatable.some((s) => s.id === currentStore.id) ? currentStore.id : creatable[0]?.id ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStoreId(pick);
  }, [creatable, currentStore, storeId]);

  const [services, setServices] = useState<ServiceItem[] | null>(null);
  const [activeType, setActiveType] = useState<string>(SERVICE_TYPES[0]);
  const [itemSearch, setItemSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);

  const [phone, setPhone] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [dob, setDob] = useState("");

  const [advance, setAdvance] = useState("");
  const [discount, setDiscount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [deliveryAt, setDeliveryAt] = useState(() => inHours(48));
  const [preset, setPreset] = useState(48);
  const [orderAt, setOrderAt] = useState(() => toLocalInput(new Date()));
  // Home pick & drop
  const [pickup, setPickup] = useState(false);
  const [express, setExpress] = useState(false);
  const [kmText, setKmText] = useState("");

  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; number: number; waUrl?: string; notified?: boolean } | null>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  // Opened from the Requests inbox (/orders/new?request=<id>): prefill from what the customer sent.
  const [request, setRequest] = useState<OrderRequest | null>(null);
  const prefilled = useRef(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("request");
    if (!id) return;
    let cancelled = false;
    repo.getRequest(id).then((r) => {
      if (cancelled || !r) return;
      if (r.status !== "new") { toast.info(t("req.converted")); return; }
      prefilled.current = false;
      setRequest(r);
      setStoreId(r.shop_id);
      setPhone(r.phone);
      setName(r.name);
      setAddress(r.address);
      setDob(r.dob ?? "");
      setPickup(r.pickup);
      setExpress(r.pickup && r.express === true);
      setKmText(r.pickup && typeof r.distance_km === "number" ? String(r.distance_km) : "");
      if (r.wanted_date) { setPreset(0); setDeliveryAt(onDay(r.wanted_date)); }
      else if (r.pickup && r.express) { setPreset(PRESETS[0].hours); setDeliveryAt(inHours(PRESETS[0].hours)); }
    }).catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo]);
  useEffect(() => {
    if (!request || prefilled.current || !services || storeId !== request.shop_id) return;
    prefilled.current = true;
    const lines: CartLine[] = [];
    let missing = false;
    for (const it of request.items) {
      const svc = services.find((s) => s.id === it.service_id) ?? services.find((s) => s.item_name === it.item_name && s.service_type === it.service_type);
      if (svc) lines.push({ service: svc, qty: it.qty, notes: "" });
      else missing = true;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCart(lines);
    if (missing) toast.info(t("req.missing"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, services, storeId]);

  // load rate list of the chosen store
  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setServices(null);
    repo.listServices(storeId).then((s) => !cancelled && setServices(s)).catch((e) => toast.error(e.message));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, repo]);

  // customer lookup (org-wide)
  useEffect(() => {
    if (phone.length !== 10 || !org) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCustomer(null);
      return;
    }
    let cancelled = false;
    setLookingUp(true);
    repo.findCustomer(org.id, phone).then((c) => { if (!cancelled) { setCustomer(c); setDob((d) => d || c?.dob || ""); setLookingUp(false); } }).catch(() => setLookingUp(false));
    return () => { cancelled = true; };
  }, [phone, org, repo]);

  useEffect(() => phoneRef.current?.focus(), []);

  const itemsTotal = cart.reduce((a, l) => a + l.service.price * l.qty, 0);
  const itemCount = cart.reduce((a, l) => a + l.qty, 0);
  // Same rules as the server (staff chose to deliver, so no max-range cap).
  const rules = deliverySettings(stores.find((s) => s.id === storeId)?.delivery);
  const kmNum = kmText.trim() === "" ? null : Number(kmText);
  const km = kmNum !== null && Number.isFinite(kmNum) && kmNum >= 0 && kmNum <= 500 ? kmNum : null;
  const fast = pickup && express && rules.express_enabled;
  const quote = quoteDelivery({ ...rules, max_km: Infinity }, { subtotal: itemsTotal, km, express: fast });
  const deliveryFee = pickup ? quote.delivery_fee ?? 0 : 0;
  const expressFee = pickup ? quote.express_fee : 0;
  const beforeDiscount = itemsTotal + deliveryFee + expressFee;
  const discountNum = Math.max(0, Math.round(Number(discount) || 0));
  const total = Math.max(0, beforeDiscount - discountNum);
  const advanceNum = Math.max(0, parseFloat(advance) || 0);
  const balance = Math.max(0, total - advanceNum);
  const isNew = phone.length === 10 && !customer && !lookingUp;

  const problems: string[] = [];
  if (phone.length !== 10) problems.push(t("pos.errPhone"));
  else if (isNew && !name.trim()) problems.push(t("pos.errName"));
  if (cart.length === 0) problems.push(t("pos.errItems"));
  if (pickup && kmText.trim() !== "" && km === null) problems.push(t("dl.distanceHint"));
  if (dob && !cleanDob(dob)) problems.push(t("co.errDob"));
  if (discountNum > beforeDiscount) problems.push(t("pos.errDiscount"));
  if (advanceNum > total) problems.push(t("pos.errAdvance"));
  if (new Date(deliveryAt).getTime() < new Date(orderAt).getTime()) problems.push(t("pos.errDelivery"));
  const canSubmit = problems.length === 0 && !busy && !locked;

  function add(service: ServiceItem) {
    setCart((c) => {
      const i = c.findIndex((l) => l.service.id === service.id);
      if (i >= 0) return c.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l));
      return [...c, { service, qty: 1, notes: "" }];
    });
  }
  function setQty(id: string, delta: number) {
    setCart((c) => c.flatMap((l) => (l.service.id !== id ? [l] : l.qty + delta <= 0 ? [] : [{ ...l, qty: l.qty + delta }])));
  }

  function changeStore(id: string) {
    if (id === storeId) return;
    if (cart.length) toast.info(t("pos.cartCleared"));
    setCart([]);
    setStoreId(id);
  }

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const res = await repo.createOrder({
        storeId,
        phone,
        name: customer?.name ?? name,
        address: customer?.address ?? address,
        items: cart.map((l) => ({ service_id: l.service.id, qty: l.qty, notes: l.notes || undefined })),
        advance: advanceNum,
        method,
        deliveryDate: new Date(deliveryAt).toISOString(),
        createdAt: new Date(orderAt).toISOString(),
        pickup,
        express: fast,
        distanceKm: pickup ? km : null,
        discount: discountNum,
        dob: dob || null,
        requestId: request?.id,
      });
      let waUrl: string | undefined;
      let notified = false;
      try {
        const n = await repo.notifyCustomer(res.id, "created");
        if (n.method === "api") notified = true;
        else waUrl = n.waUrl;
      } catch { /* notification is best-effort */ }
      setSheet(false);
      setDone({ id: res.id, number: res.order_number, waUrl, notified });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setPhone(""); setCustomer(null); setName(""); setAddress(""); setDob(""); setCart([]); setAdvance(""); setDiscount("");
    setMethod("cash"); setDeliveryAt(inHours(48)); setPreset(48); setOrderAt(toLocalInput(new Date())); setDone(null);
    setRequest(null);
    setPickup(false); setExpress(false); setKmText("");
    window.history.replaceState(null, "", "/orders/new");
    setTimeout(() => phoneRef.current?.focus(), 50);
  }

  if (creatable.length === 0 && stores.length > 0) return <NoAccess />;

  if (done) {
    return (
      <div className="max-w-md mx-auto py-10 text-center">
        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-5"><CheckCircle className="w-10 h-10 text-emerald-600" /></div>
        <h1 className="text-3xl font-bold text-slate-900 mb-1">{t("pos.orderCreated")}</h1>
        <p className="text-slate-500 mb-1">{t("orders.order")} <span className="font-bold text-slate-900">{generateOrderDisplay(done.number)}</span> {t("pos.orderRegistered")}</p>
        {done.notified && <p className="text-sm text-emerald-600 mb-1">{t("toast.customerNotified")}</p>}
        <div className="grid gap-3 mt-8">
          <Link href={`/orders/${done.id}#photos`}><Button size="lg" variant="gold" className="w-full"><Camera className="w-5 h-5" /> {t("photo.addItems")}</Button></Link>
          <Link href={`/orders/${done.id}/print`}><Button size="lg" className="w-full"><Printer className="w-5 h-5" /> {t("pos.printReceipt")}</Button></Link>
          {done.waUrl && (
            <a href={done.waUrl} target="_blank" rel="noreferrer"><Button size="lg" variant="outline" className="w-full text-emerald-700 border-emerald-300 hover:bg-emerald-50"><MessageCircle className="w-5 h-5" /> {t("pos.sendWhatsApp")}</Button></a>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Link href={`/orders/${done.id}`}><Button variant="outline" className="w-full">{t("pos.viewOrder")}</Button></Link>
            <Button variant="secondary" onClick={reset}>{t("pos.title")}</Button>
          </div>
        </div>
      </div>
    );
  }

  const q = itemSearch.trim().toLowerCase();
  const list = (services ?? []).filter((s) => (q ? s.item_name.toLowerCase().includes(q) : s.service_type === activeType));
  const typesWithItems = new Set((services ?? []).map((s) => s.service_type));

  const cartPanel = (
    <div className="space-y-4">
      {cart.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-8">{t("pos.clickToAdd")}</p>
      ) : (
        <div className="space-y-2.5 max-h-[38vh] lg:max-h-[34vh] overflow-y-auto custom-scrollbar pr-0.5">
          {cart.map((l) => (
            <div key={l.service.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0"><GarmentIcon name={l.service.item_name} iconName={l.service.icon_name} className="w-5 h-5" /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 leading-snug">{tItem(l.service.item_name)}</p>
                  <p className="text-xs text-slate-500">{tServiceType(l.service.service_type)} · {formatCurrency(l.service.price)}</p>
                </div>
                <span className="text-sm font-bold tabular-nums">{formatCurrency(l.service.price * l.qty)}</span>
              </div>
              {l.notes && <p className="mt-2 text-xs text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md">📝 {l.notes}</p>}
              <div className="flex items-center justify-between mt-2.5">
                <div className="flex items-center gap-1">
                  <button onClick={() => setQty(l.service.id, -1)} aria-label="-" className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                  <span className="w-8 text-center text-sm font-semibold tabular-nums">{l.qty}</span>
                  <button onClick={() => setQty(l.service.id, 1)} aria-label="+" className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => { setNoteFor(l.service.id); setNoteText(l.notes); }} aria-label={t("pos.garmentNotes")} className="p-2 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"><StickyNote className="w-4 h-4" /></button>
                  <button onClick={() => setQty(l.service.id, -l.qty)} aria-label="Remove" className="p-2 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {cart.length > 0 && (
        <div className="space-y-4 border-t border-slate-200 pt-4">
          <div className="flex justify-between text-sm"><span className="text-slate-500">{t("pos.subtotal")} ({itemCount} {t("common.items")})</span><span className="font-bold text-lg tabular-nums">{formatCurrency(itemsTotal)}</span></div>

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: false, label: t("dl.counter"), icon: StoreIcon },
                { value: true, label: t("dl.title"), icon: Truck },
              ].map((o) => (
                <button key={String(o.value)} type="button" aria-pressed={pickup === o.value} onClick={() => setPickup(o.value)} className={cn("min-h-10 px-2 py-1.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 text-center leading-tight cursor-pointer", pickup === o.value ? "border-primary bg-primary/10 text-primary" : "border-slate-300 text-slate-600 hover:bg-slate-50")}>
                  <o.icon className="w-4 h-4 shrink-0" /> {o.label}
                </button>
              ))}
            </div>
            {pickup && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className={cn("grid gap-2 items-end", rules.express_enabled ? "grid-cols-2" : "grid-cols-1")}>
                  <Input label={t("dl.distance")} type="number" inputMode="decimal" min={0} max={500} step={0.1} placeholder="0.0" value={kmText} onChange={(e) => setKmText(e.target.value)} />
                  {rules.express_enabled && (
                    <button
                      type="button"
                      aria-pressed={express}
                      onClick={() => {
                        const on = !express;
                        setExpress(on);
                        if (on) { setPreset(PRESETS[0].hours); setDeliveryAt(inHours(PRESETS[0].hours)); }
                      }}
                      className={cn("h-11 px-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-center gap-1 cursor-pointer", express ? "border-amber-400 bg-amber-50 text-amber-800" : "border-slate-300 text-slate-600 hover:bg-white")}
                    >
                      <Zap className="w-4 h-4 shrink-0" /> {t("dl.fast")}
                    </button>
                  )}
                </div>
                {km === null && <p className="text-xs text-slate-500">{t("dl.distanceHint")}</p>}
                <div className="flex justify-between gap-2 text-sm">
                  <span className="text-slate-500">{t("dl.charge")}{km !== null && quote.extra_km > 0 ? ` (${fill(t("dl.extraKm"), { n: quote.extra_km, amt: formatCurrency(rules.per_km) })})` : ""}</span>
                  <span className={cn("font-semibold tabular-nums shrink-0", km !== null && deliveryFee === 0 && "text-emerald-600")}>{km === null ? "—" : deliveryFee === 0 ? t("dl.free") : formatCurrency(deliveryFee)}</span>
                </div>
                {expressFee > 0 && (
                  <div className="flex justify-between gap-2 text-sm"><span className="text-slate-500">{t("dl.fast")}</span><span className="font-semibold tabular-nums">{formatCurrency(expressFee)}</span></div>
                )}
                <div className="flex justify-between gap-2 text-sm font-bold border-t border-slate-200 pt-2"><span>{t("common.total")}</span><span className="tabular-nums">{formatCurrency(total)}</span></div>
              </div>
            )}
          </div>

          <Input label={t("pos.discountLabel")} type="number" inputMode="numeric" min={0} max={beforeDiscount} step={1} placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} hint={birthdayIn(dob) !== null ? `🎂 ${t("bd.title")}` : undefined} />
          {discountNum > 0 && <div className="flex justify-between text-sm font-bold"><span>{t("common.total")}</span><span className="tabular-nums">{formatCurrency(total)}</span></div>}

          <div>
            <Input label={t("pos.advanceLabel")} type="number" inputMode="decimal" min={0} max={total} placeholder="0" value={advance} onChange={(e) => setAdvance(e.target.value)} />
            <div className="flex gap-2 mt-2">
              <Button size="sm" variant="outline" onClick={() => setAdvance("")}>{t("pos.advNone")}</Button>
              <Button size="sm" variant="outline" onClick={() => setAdvance(String(Math.round(total / 2)))}>{t("pos.advHalf")}</Button>
              <Button size="sm" variant="outline" onClick={() => setAdvance(String(total))}>{t("pos.advFull")}</Button>
            </div>
          </div>

          {advanceNum > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {(["cash", "upi", "card"] as PaymentMethod[]).map((m) => (
                <button key={m} type="button" onClick={() => setMethod(m)} className={cn("h-10 rounded-xl border text-sm font-medium cursor-pointer", method === m ? "border-primary bg-primary/10 text-primary" : "border-slate-300 text-slate-600 hover:bg-slate-50")}>{t(`method.${m}` as TranslationKey)}</button>
              ))}
            </div>
          )}

          <div className="flex justify-between text-sm font-bold"><span>{t("pos.balanceDue")}</span><span className={cn("tabular-nums", balance > 0 ? "text-red-600" : "text-emerald-600")}>{formatCurrency(balance)}</span></div>

          <div>
            <p className="text-sm font-medium text-slate-700 mb-1.5">{t("pos.deliveryTime")}</p>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {PRESETS.map((p) => (
                <button key={p.hours} type="button" onClick={() => { setPreset(p.hours); setDeliveryAt(inHours(p.hours)); }} className={cn("px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer", preset === p.hours ? "border-primary bg-primary/10 text-primary" : "border-slate-300 text-slate-600 hover:bg-slate-50")}>{t(p.key)}</button>
              ))}
            </div>
            <input type="datetime-local" aria-label={t("pos.deliveryTime")} value={deliveryAt} onChange={(e) => { setDeliveryAt(e.target.value); setPreset(0); }} className="w-full h-11 px-3 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary" />
          </div>

          <details className="text-sm">
            <summary className="cursor-pointer text-slate-500 hover:text-slate-800 select-none">{t("pos.moreOptions")}</summary>
            <div className="mt-2"><Input label={t("pos.orderDateTime")} type="datetime-local" value={orderAt} onChange={(e) => setOrderAt(e.target.value)} /></div>
          </details>

          {problems.length > 0 && (
            <ul className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-0.5">
              {problems.map((p) => <li key={p}>• {p}</li>)}
            </ul>
          )}
          <Button size="lg" className="w-full" onClick={submit} disabled={!canSubmit} loading={busy}>
            <CheckCircle className="w-5 h-5" /> {t("pos.createOrder")} — {formatCurrency(total)}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t("pos.title")}</h1>
        <p className="text-sm text-slate-500">{t("pos.subtitle")}</p>
      </div>

      {request && (
        <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <p className="flex items-center gap-2 font-semibold"><Inbox className="w-4 h-4" /> {t("req.fromBanner")} · {request.name}</p>
          <p className="mt-1 flex items-center gap-1.5">
            {request.pickup ? <Home className="w-4 h-4" /> : <StoreIcon className="w-4 h-4" />}
            {request.pickup ? t("req.pickup") : t("req.dropoff")}{request.address ? ` — ${request.address}` : ""}
          </p>
          {request.pickup && (request.express || request.location) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              {request.express && <span className="inline-flex items-center gap-1 font-semibold text-amber-800"><Zap className="w-4 h-4" /> {t("dl.fast")}</span>}
              {request.location && (
                <a href={mapsLink(request.location)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold underline underline-offset-2">
                  <MapPin className="w-4 h-4" /> {t("dl.customerLocation")}{typeof request.distance_km === "number" ? ` · ${fill(t("dl.away"), { km: request.distance_km })}` : ""}
                </a>
              )}
            </p>
          )}
          {request.wanted_date && <p className="mt-1 flex items-center gap-1.5 font-semibold"><CalendarDays className="w-4 h-4" /> {t("req.wanted")} {formatDateShort(request.wanted_date)}</p>}
          {request.note && <p className="mt-1">📝 {request.note}</p>}
          <PhotoGrid photos={request.photos ?? []} className="mt-2" />
        </div>
      )}

      {locked && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3"><Lock className="w-4 h-4" /> {t("shell.locked")}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 items-start">
        <div className="space-y-5 min-w-0">
          {/* Customer */}
          <Card>
            <CardHeader title={t("pos.customerLookup")} icon={<Search className="w-4 h-4" />} />
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <Input
                    ref={phoneRef}
                    label={t("common.phone")}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={t("pos.phonePlaceholder")}
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "").slice(0, 10)); setDob(""); /* belongs to the previous number */ }}
                    className="font-mono tracking-wider text-base"
                  />
                  {lookingUp && <Spinner className="absolute right-3 top-[38px] w-4 h-4" />}
                </div>
                {creatable.length > 1 && (
                  <Select label={t("pos.store")} value={storeId} onChange={(e) => changeStore(e.target.value)} options={creatable.map((s) => ({ value: s.id, label: s.name }))} />
                )}
              </div>

              {customer && (
                <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-emerald-900 truncate">{customer.name}</p>
                    <p className="text-xs text-emerald-700 truncate">{customer.phone}{customer.address ? ` · ${customer.address}` : ""}</p>
                  </div>
                  <span className="text-xs font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">{t("pos.existing")}</span>
                </div>
              )}
              {isNew && (
                <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl space-y-3">
                  <div className="flex items-center gap-2 text-sm font-medium text-sky-800"><UserPlus className="w-4 h-4" /> {t("pos.newCustomerTitle")}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input placeholder={t("pos.customerNamePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label={t("pos.customerNamePlaceholder")} />
                    <Input placeholder={t("pos.customerAddressPlaceholder")} value={address} onChange={(e) => setAddress(e.target.value)} aria-label={t("pos.customerAddressPlaceholder")} />
                  </div>
                </div>
              )}
              {phone.length === 10 && !lookingUp && (
                <div className="space-y-2">
                  <Input label={t("bd.dob")} type="date" min="1900-01-01" max={addDays(todayIST(), -1)} value={dob} onChange={(e) => setDob(e.target.value)} />
                  {birthdayIn(dob) !== null && <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600"><BirthdayTag dob={dob} /> {t("bd.giveDiscount")}</p>}
                </div>
              )}
            </div>
          </Card>

          {/* Services */}
          <Card>
            <CardHeader title={t("pos.selectServices")} icon={<ShoppingBag className="w-4 h-4" />} />
            <div className="p-5 space-y-4">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder={t("pos.searchItems")} aria-label={t("pos.searchItems")} className="w-full h-11 pl-10 pr-9 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary" />
                {itemSearch && <button onClick={() => setItemSearch("")} aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>}
              </div>
              {!q && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
                  {SERVICE_TYPES.filter((s) => typesWithItems.has(s) || s === activeType).map((type) => (
                    <button key={type} onClick={() => setActiveType(type)} className={cn("px-4 h-10 text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer transition-colors", activeType === type ? "bg-primary text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>{tServiceType(type)}</button>
                  ))}
                </div>
              )}
              {services === null ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
              ) : list.length === 0 ? (
                <EmptyState title={t("pos.noServices")} description={can("services.manage", storeId) ? undefined : undefined} action={can("services.manage", storeId) ? <Link href="/settings"><Button variant="outline">{t("nav.settings")}</Button></Link> : undefined} />
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {list.map((s) => {
                    const line = cart.find((l) => l.service.id === s.id);
                    return (
                      <button key={s.id} onClick={() => add(s)} className={cn("relative p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer active:scale-[0.97] hover:shadow-md", line ? "border-primary bg-primary/5" : "border-slate-200 bg-white hover:border-primary/40")}>
                        <GarmentIcon name={s.item_name} iconName={s.icon_name} className="w-8 h-8 mb-2" />
                        <p className="text-sm font-semibold text-slate-900 truncate">{tItem(s.item_name)}</p>
                        <p className="text-xs text-slate-500">{q ? `${tServiceType(s.service_type)} · ` : ""}{formatCurrency(s.price)}</p>
                        {line && <span className="absolute -top-2 -right-2 min-w-6 h-6 px-1.5 bg-primary text-white text-xs font-bold rounded-full flex items-center justify-center shadow">{line.qty}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Desktop cart */}
        <Card className="hidden lg:block sticky top-20">
          <CardHeader title={t("pos.orderSummary")} />
          <div className="p-5">{cartPanel}</div>
        </Card>
      </div>

      {/* Mobile bottom bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 px-3">
          <button onClick={() => setSheet(true)} className="w-full h-14 rounded-2xl bg-primary text-white shadow-xl shadow-primary/30 flex items-center justify-between px-5 cursor-pointer">
            <span className="font-semibold whitespace-nowrap">{itemCount} {t("common.items")}</span>
            <span className="font-bold flex items-center gap-2 whitespace-nowrap">{formatCurrency(total)} · {t("pos.review")}</span>
          </button>
        </div>
      )}
      {/* keep the last cards clear of the floating review bar */}
      {cart.length > 0 && <div className="h-20 lg:hidden" aria-hidden />}
      <div className="lg:hidden">
        <Modal open={sheet} onClose={() => setSheet(false)} title={t("pos.orderSummary")}>{cartPanel}</Modal>
      </div>

      <Modal
        open={noteFor !== null}
        onClose={() => setNoteFor(null)}
        title={t("pos.garmentNotes")}
        footer={<><Button variant="outline" className="flex-1" onClick={() => setNoteFor(null)}>{t("common.cancel")}</Button><Button className="flex-1" onClick={() => { setCart((c) => c.map((l) => (l.service.id === noteFor ? { ...l, notes: noteText.trim() } : l))); setNoteFor(null); }}>{t("pos.saveNote")}</Button></>}
      >
        <Textarea label={t("pos.notesLabel")} placeholder={t("pos.notesPlaceholder")} value={noteText} onChange={(e) => setNoteText(e.target.value)} autoFocus />
      </Modal>
    </>
  );
}
