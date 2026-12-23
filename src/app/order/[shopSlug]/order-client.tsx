"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Home, MapPin, MessageCircle, Minus, Phone, Plus, Store as StoreIcon } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { GarmentIcon } from "@/components/ui/garment-icon";
import { Logo } from "@/components/ui";
import { InstallAppButton } from "@/components/pwa/install-button";
import { MyOrders } from "@/components/customer/my-orders";
import { newRequestId, saveRequest as rememberRequest, type SavedRequest } from "@/lib/customer-history";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/translations";
import { buildCustomerRequestMessage } from "@/lib/messages";
import { cn, formatCurrency, getWhatsAppUrl } from "@/lib/utils";
import { SERVICE_TYPES, type PublicStorePayload, type ServiceType } from "@/lib/types/database";

type Shop = PublicStorePayload["shop"];
type Service = PublicStorePayload["services"][number];

const SAVED_KEY = "washdesk_customer";
const LOCALES: Locale[] = ["en", "hi", "gu"];

export function OrderNotFound() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-backdrop flex items-center justify-center p-6 text-center">
      <div>
        <h1 className="text-2xl font-bold text-navy mb-2">{t("co.notFound")}</h1>
        <p className="text-lg text-slate-600 max-w-sm">{t("co.notFoundDesc")}</p>
      </div>
    </div>
  );
}

/** Big, plain, one-thing-at-a-time ordering screen. Large text and tap targets for elders and kids. */
export function OrderClient({ shop, services }: { shop: Shop; services: Service[] }) {
  const { t, tItem, tServiceType, locale, setLocale } = useLanguage();
  const topRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sent, setSent] = useState(false);
  const [saved, setSaved] = useState(false); // request reached the shop's app (WhatsApp is the backup either way)
  const [sending, setSending] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pickup, setPickup] = useState(true);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  // Returning customers don't retype their details.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED_KEY) || "null");
      if (saved) {
        /* eslint-disable react-hooks/set-state-in-effect */
        setName(saved.name || "");
        setPhone(saved.phone || "");
        setAddress(saved.address || "");
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      /* ignore broken storage */
    }
  }, []);

  const groups = useMemo(
    () =>
      SERVICE_TYPES.map((type) => ({ type, items: services.filter((s) => s.service_type === type) })).filter((g) => g.items.length > 0),
    [services]
  );
  const chosen = services.filter((s) => (qty[s.id] ?? 0) > 0);
  const count = chosen.reduce((n, s) => n + qty[s.id], 0);
  const total = chosen.reduce((n, s) => n + qty[s.id] * s.price, 0);
  const hasPhone = shop.phone.replace(/\D/g, "").length >= 10;

  function change(id: string, delta: number) {
    setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(99, (q[id] ?? 0) + delta)) }));
    setError("");
  }

  function go(next: 1 | 2 | 3) {
    setError("");
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validate(forStep: 1 | 2): boolean {
    if (forStep === 1 && count === 0) return fail(t("co.errItems"));
    if (forStep === 2) {
      if (name.trim().length < 2) return fail(t("co.errName"));
      if (!/^[6-9]\d{9}$/.test(phone)) return fail(t("co.errPhone"));
      if (address.trim().length < 5) return fail(t("co.errAddress"));
    }
    return true;
  }
  function fail(msg: string) {
    setError(msg);
    return false;
  }

  function waLink(): string {
    const message = buildCustomerRequestMessage(shop.name, {
      name: name.trim(),
      phone,
      address: address.trim(),
      pickup,
      note: note.trim(),
      lines: chosen.map((s) => ({ name: s.item_name, service: s.service_type, qty: qty[s.id], price: s.price })),
    });
    return getWhatsAppUrl(shop.phone, message);
  }

  /** Save the request in the shop's app so staff see it even if WhatsApp is never sent. Never blocks WhatsApp. */
  async function saveRequest(): Promise<boolean> {
    try {
      const res = await fetch("/api/order-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: shop.slug,
          name: name.trim(),
          phone,
          address: address.trim(),
          pickup,
          note: note.trim(),
          items: chosen.map((s) => ({ service_id: s.id, qty: qty[s.id] })),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function send() {
    if (sending) return;
    setSending(true);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ name: name.trim(), phone, address: address.trim() }));
    } catch {
      /* private mode: fine */
    }
    // Remember it on this phone so "Your orders" can offer "Order again" (WhatsApp may still be unsent, that is fine).
    rememberRequest({
      kind: "request",
      id: newRequestId(),
      slug: shop.slug,
      at: new Date().toISOString(),
      pickup,
      total,
      lines: chosen.map((s) => ({ service_id: s.id, item_name: s.item_name, service_type: s.service_type, qty: qty[s.id], price: s.price })),
    });
    // Wait briefly for the save, but never leave the customer stuck on a slow network.
    const ok = await Promise.race([saveRequest(), new Promise<boolean>((r) => setTimeout(() => r(false), 4000))]);
    setSaved(ok);
    setSent(true);
    setSending(false);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.location.assign(waLink());
  }

  /** "Order again": refill the cart from a past order (matching today's rate list), then jump to review. */
  function reorder(past: SavedRequest) {
    const next: Record<string, number> = {};
    for (const l of past.lines) {
      const match =
        services.find((s) => s.id === l.service_id) ??
        services.find((s) => s.item_name === l.item_name && s.service_type === l.service_type);
      if (match) next[match.id] = Math.min(99, (next[match.id] ?? 0) + l.qty);
    }
    if (Object.keys(next).length === 0) {
      setError(t("co.errReorder"));
      return;
    }
    setQty(next);
    setNote("");
    setPickup(past.pickup);
    const detailsOk = name.trim().length >= 2 && /^[6-9]\d{9}$/.test(phone) && address.trim().length >= 5;
    go(detailsOk ? 3 : 2);
  }

  function reset() {
    setQty({});
    setNote("");
    setSent(false);
    setSaved(false);
    setStep(1);
  }

  const fieldCls =
    "w-full rounded-2xl border-2 border-slate-300 bg-white px-4 py-4 text-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/20";
  const labelCls = "block text-lg font-bold text-navy mb-2";

  return (
    <div className="min-h-screen bg-backdrop text-slate-900 pb-40">
      {/* Header */}
      <header className="bg-navy text-white px-4 pt-5 pb-8 border-b-4 border-gold">
        <div className="max-w-xl mx-auto">
          <div className="flex gap-2 mb-5" role="group" aria-label="Language">
            {LOCALES.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLocale(l)}
                aria-pressed={locale === l}
                className={cn(
                  "flex-1 rounded-xl py-3 text-lg font-bold border-2 transition-colors cursor-pointer",
                  locale === l ? "bg-white text-navy border-white" : "bg-transparent text-white/80 border-white/30"
                )}
              >
                {LOCALE_LABELS[l]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gold/15 border border-gold/40 flex items-center justify-center shrink-0">
              <StoreIcon className="w-6 h-6 text-gold" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold leading-tight break-words">{shop.name}</h1>
              {shop.address && <p className="text-base text-white/60 truncate">{shop.address}</p>}
            </div>
          </div>
          {(hasPhone || shop.address) && (
            <div className="mt-4 grid grid-flow-col auto-cols-fr gap-2">
              {hasPhone && (
                <a
                  href={`tel:+91${shop.phone.replace(/\D/g, "").slice(-10)}`}
                  className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-w-0 rounded-xl border border-white/25 bg-white/10 text-white text-sm sm:text-base font-bold leading-tight text-center px-1.5 py-2.5 active:scale-95"
                >
                  <Phone className="w-5 h-5" /> {t("co.callShort")}
                </a>
              )}
              {hasPhone && (
                <a
                  href={getWhatsAppUrl(shop.phone, `Hello ${shop.name}`)}
                  className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-w-0 rounded-xl border border-white/25 bg-white/10 text-white text-sm sm:text-base font-bold leading-tight text-center px-1.5 py-2.5 active:scale-95"
                >
                  <MessageCircle className="w-5 h-5" /> WhatsApp
                </a>
              )}
              {shop.address && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-w-0 rounded-xl border border-white/25 bg-white/10 text-white text-sm sm:text-base font-bold leading-tight text-center px-1.5 py-2.5 active:scale-95"
                >
                  <MapPin className="w-5 h-5" /> {t("co.directions")}
                </a>
              )}
            </div>
          )}
          <InstallAppButton variant="gold" size="lg" className="mt-3 w-full" />
        </div>
      </header>

      <main ref={topRef} className="max-w-xl mx-auto px-4 -mt-4 scroll-mt-2">
        {!sent && step === 1 && <MyOrders slug={shop.slug} onReorder={reorder} />}
        {sent ? (
          <section className="bg-white rounded-3xl shadow-lg border border-slate-200 p-6 text-center">
            <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
              <Check className="w-12 h-12" strokeWidth={3} />
            </div>
            <h2 className="text-3xl font-extrabold text-navy mb-3">{t("co.doneTitle")}</h2>
            {saved && (
              <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-700 text-lg font-bold px-4 py-2 mb-4">
                <Check className="w-5 h-5" strokeWidth={3} /> {t("co.saved")}
              </p>
            )}
            <p className="text-xl text-slate-700 leading-relaxed mb-6">{t("co.doneDesc")}</p>
            <a
              href={waLink()}
              className="flex items-center justify-center gap-3 w-full rounded-2xl bg-[#25D366] text-white text-xl font-bold py-5 active:scale-[0.99]"
            >
              <MessageCircle className="w-7 h-7" /> {t("co.openAgain")}
            </a>
            <button
              type="button"
              onClick={reset}
              className="mt-4 w-full rounded-2xl border-2 border-slate-300 text-slate-700 text-xl font-bold py-4 cursor-pointer"
            >
              {t("co.newOrder")}
            </button>
            <InstallAppButton variant="ghost" size="lg" labelKey="pwa.installShop" className="mt-3 w-full text-lg text-primary" />
          </section>
        ) : (
          <section className="bg-white rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
            {/* Progress */}
            <div className="px-5 pt-5">
              <p className="text-base font-semibold text-slate-500 mb-2">
                {t("co.step")} {step} {t("co.of")} 3
              </p>
              <div className="flex gap-2" aria-hidden>
                {[1, 2, 3].map((n) => (
                  <div key={n} className={cn("h-2 flex-1 rounded-full", n <= step ? "bg-gold" : "bg-slate-200")} />
                ))}
              </div>
            </div>

            {/* STEP 1 — pick clothes */}
            {step === 1 && (
              <div className="px-4 pt-4 pb-6">
                <h2 className="text-3xl font-extrabold text-navy px-1">{t("co.s1")}</h2>
                <p className="text-lg text-slate-600 px-1 mt-1 mb-4">{t("co.s1Hint")}</p>

                {groups.length === 0 ? (
                  <p className="text-xl text-slate-700 bg-amber-50 border border-amber-200 rounded-2xl p-4">{t("co.noRates")}</p>
                ) : (
                  groups.map((g) => (
                    <div key={g.type} className="mb-5">
                      <h3 className="text-xl font-bold text-navy bg-gold-soft border-l-4 border-gold rounded-xl px-4 py-2.5 mb-2">
                        {tServiceType(g.type as ServiceType)}
                      </h3>
                      <ul className="space-y-2">
                        {g.items.map((s) => {
                          const n = qty[s.id] ?? 0;
                          return (
                            <li
                              key={s.id}
                              className={cn(
                                "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 p-3 transition-colors",
                                n > 0 ? "border-gold bg-gold-soft" : "border-slate-200"
                              )}
                            >
                              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-slate-50 flex items-center justify-center shrink-0">
                                <GarmentIcon name={s.item_name} iconName={s.icon_name} className="w-9 h-9 sm:w-10 sm:h-10" />
                              </div>
                              <div className="min-w-[7rem] flex-1">
                                <p className="text-xl font-bold text-slate-900 leading-tight break-words">{tItem(s.item_name)}</p>
                                <p className="text-lg text-slate-600">{formatCurrency(s.price)}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 ml-auto">
                                {n > 0 && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => change(s.id, -1)}
                                      aria-label={t("co.less")}
                                      className="w-12 h-12 rounded-full border-2 border-slate-300 bg-white flex items-center justify-center active:scale-95 cursor-pointer"
                                    >
                                      <Minus className="w-6 h-6" />
                                    </button>
                                    <span className="w-8 text-center text-2xl font-extrabold text-navy">{n}</span>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => change(s.id, 1)}
                                  aria-label={t("co.add")}
                                  className="w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center active:scale-95 cursor-pointer"
                                >
                                  <Plus className="w-6 h-6" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))
                )}

                {/* Escape hatch: people who don't want to tap through anything */}
                {hasPhone && (
                  <div className="mt-2 rounded-2xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-lg font-bold text-navy mb-3">{t("co.notSure")}</p>
                    <div className="grid grid-cols-2 gap-3">
                      <a
                        href={`tel:+91${shop.phone.replace(/\D/g, "").slice(-10)}`}
                        className="flex items-center justify-center gap-2 min-w-0 rounded-xl bg-navy text-white text-base sm:text-lg font-bold leading-tight text-center px-2 py-4"
                      >
                        <Phone className="w-5 h-5 shrink-0" /> {t("co.call")}
                      </a>
                      <a
                        href={getWhatsAppUrl(shop.phone, `Hello ${shop.name}`)}
                        className="flex items-center justify-center gap-2 min-w-0 rounded-xl bg-[#25D366] text-white text-base sm:text-lg font-bold leading-tight text-center px-2 py-4"
                      >
                        <MessageCircle className="w-5 h-5 shrink-0" /> {t("co.chat")}
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 2 — who and where */}
            {step === 2 && (
              <div className="px-5 pt-4 pb-6 space-y-5">
                <h2 className="text-3xl font-extrabold text-navy">{t("co.s2")}</h2>

                <div>
                  <label htmlFor="co-name" className={labelCls}>{t("co.name")}</label>
                  <input id="co-name" className={fieldCls} value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="co-phone" className={labelCls}>{t("co.phone")}</label>
                  <input
                    id="co-phone"
                    className={fieldCls}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  />
                </div>

                <div>
                  <p className={labelCls}>{t("co.how")}</p>
                  <div className="grid gap-3">
                    {[
                      { value: true, label: t("co.pickup"), icon: Home },
                      { value: false, label: t("co.dropoff"), icon: StoreIcon },
                    ].map((o) => (
                      <button
                        key={String(o.value)}
                        type="button"
                        onClick={() => setPickup(o.value)}
                        aria-pressed={pickup === o.value}
                        className={cn(
                          "flex items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left text-xl font-bold cursor-pointer",
                          pickup === o.value ? "border-primary bg-sky-50 text-navy" : "border-slate-300 text-slate-700"
                        )}
                      >
                        <o.icon className="w-7 h-7 shrink-0" />
                        <span className="flex-1">{o.label}</span>
                        {pickup === o.value && <Check className="w-7 h-7 text-primary shrink-0" strokeWidth={3} />}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="co-address" className={labelCls}>{t("co.address")}</label>
                  <textarea
                    id="co-address"
                    rows={3}
                    className={fieldCls}
                    placeholder={t("co.addressHint")}
                    autoComplete="street-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="co-note" className={labelCls}>{t("co.note")}</label>
                  <input id="co-note" className={fieldCls} placeholder={t("co.noteHint")} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              </div>
            )}

            {/* STEP 3 — review */}
            {step === 3 && (
              <div className="px-5 pt-4 pb-6">
                <h2 className="text-3xl font-extrabold text-navy mb-4">{t("co.s3")}</h2>

                <div className="rounded-2xl border-2 border-slate-200 divide-y divide-slate-200">
                  {chosen.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="text-xl font-bold leading-tight">
                          {qty[s.id]} × {tItem(s.item_name)}
                        </p>
                        <p className="text-base text-slate-500">{tServiceType(s.service_type)}</p>
                      </div>
                      <p className="text-xl font-bold shrink-0">{formatCurrency(qty[s.id] * s.price)}</p>
                    </div>
                  ))}
                  <div className="flex items-center justify-between p-4 bg-slate-50 rounded-b-2xl">
                    <p className="text-xl font-bold">{t("co.estTotal")}</p>
                    <p className="text-2xl font-extrabold text-navy">{formatCurrency(total)}</p>
                  </div>
                </div>
                <p className="text-base text-slate-600 mt-2 mb-5">{t("co.estNote")}</p>

                <div className="rounded-2xl border-2 border-slate-200 p-4 text-lg space-y-1">
                  <p className="font-bold text-xl">{name}</p>
                  <p>{phone}</p>
                  <p className="text-slate-600">{pickup ? t("co.pickup") : t("co.dropoff")}</p>
                  <p className="text-slate-600">{address}</p>
                  {note && <p className="text-slate-600 italic">“{note}”</p>}
                </div>
                <button
                  type="button"
                  onClick={() => go(2)}
                  className="mt-3 text-lg font-bold text-primary underline underline-offset-4 cursor-pointer"
                >
                  {t("co.edit")}
                </button>

                {!hasPhone && <p className="mt-4 text-lg text-red-700 bg-red-50 rounded-xl p-3">{t("co.noPhone")}</p>}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="max-w-xl mx-auto px-4 mt-8 flex items-center justify-center gap-2 text-sm text-slate-500">
        {t("common.poweredBy")} <Logo size="sm" />
      </footer>

      {/* Sticky action bar */}
      {!sent && (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-white border-t-2 border-slate-200 shadow-[0_-8px_24px_rgba(15,23,42,0.08)]">
          <div className="max-w-xl mx-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {error && (
              <p role="alert" className="mb-2 rounded-xl bg-red-50 text-red-700 text-lg font-bold px-4 py-2.5 text-center">
                {error}
              </p>
            )}
            {step === 1 && count > 0 && (
              <p className="text-center text-lg font-semibold text-slate-700 mb-2">
                {count} {t("co.items")} · {t("co.estTotal")} {formatCurrency(total)}
              </p>
            )}
            {step === 3 && <p className="text-center text-base font-semibold text-slate-600 mb-2">{t("co.sendHint")}</p>}
            <div className="flex gap-3">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => go((step - 1) as 1 | 2)}
                  aria-label={t("common.back")}
                  className="w-16 shrink-0 rounded-2xl border-2 border-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-7 h-7" />
                </button>
              )}
              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => validate(step as 1 | 2) && go((step + 1) as 2 | 3)}
                  className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-primary text-white text-xl font-bold py-4 active:scale-[0.99] cursor-pointer"
                >
                  {t("co.next")} <ArrowRight className="w-6 h-6" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!hasPhone || sending}
                  onClick={send}
                  className="flex-1 flex items-center justify-center gap-3 rounded-2xl bg-[#25D366] text-white text-xl font-bold py-4 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  <MessageCircle className="w-7 h-7" /> {t("co.sendWa")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
