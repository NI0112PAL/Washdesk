"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Home, LoaderCircle, LocateFixed, MapPin, MessageCircle, Minus, PackageSearch, Phone, Plus, Store as StoreIcon, Zap } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { GarmentIcon } from "@/components/ui/garment-icon";
import { Logo } from "@/components/ui";
import { InstallAppButton } from "@/components/pwa/install-button";
import { MyOrders } from "@/components/customer/my-orders";
import { newRequestId, saveRequest as rememberRequest, setRequestToken, type SavedRequest } from "@/lib/customer-history";
import { AddPhotoButton, PhotoGrid } from "@/components/ui/photos";
import { MAX_DELIVERY_DAYS, addDays, cleanDob, cleanWantedDate, todayIST } from "@/lib/dates";
import { MAX_CUSTOMER_PHOTOS } from "@/lib/photos";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/translations";
import { buildCustomerRequestMessage } from "@/lib/messages";
import { distanceKm, fill, isLatLng, mapsLink, quoteDelivery, type LatLng } from "@/lib/delivery";
import { cn, formatCurrency, formatDateShort, getWhatsAppUrl } from "@/lib/utils";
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
  const [express, setExpress] = useState(false);
  const [location, setLocation] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState<"idle" | "busy" | "fail">("idle");
  const [note, setNote] = useState("");
  const [dob, setDob] = useState("");
  const [wanted, setWanted] = useState(""); // delivery date picked by the customer; "" = the usual one
  const [photos, setPhotos] = useState<{ id: string; url: string }[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [photosLost, setPhotosLost] = useState(false);
  const [token, setToken] = useState(""); // tracking link of the sent order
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
        setDob(cleanDob(saved.dob) ?? "");
        if (isLatLng(saved.location)) setLocation(saved.location);
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      /* ignore broken storage */
    }
  }, []);

  // Android app (android-customer): the phone's Back button goes one step back instead of leaving the order.
  useEffect(() => {
    if (sent || step === 1) return;
    const onBack = (e: Event) => {
      e.preventDefault(); // tells the app that Back was handled here
      setError("");
      setStep((s) => (s === 3 ? 2 : 1));
    };
    window.addEventListener("washdesk:back", onBack);
    return () => window.removeEventListener("washdesk:back", onBack);
  }, [step, sent]);

  const groups = useMemo(
    () =>
      SERVICE_TYPES.map((type) => ({ type, items: services.filter((s) => s.service_type === type) })).filter((g) => g.items.length > 0),
    [services]
  );
  const chosen = services.filter((s) => (qty[s.id] ?? 0) > 0);
  const count = chosen.reduce((n, s) => n + qty[s.id], 0);
  const total = chosen.reduce((n, s) => n + qty[s.id] * s.price, 0);
  const hasPhone = shop.phone.replace(/\D/g, "").length >= 10;

  // Home pick & drop charge (the server works it out again from the same rules when the order is saved).
  const rules = shop.delivery;
  const fast = pickup && express && rules.express_enabled;
  // Usual delivery is after 2 days, Fast is the same day. The shop confirms either way.
  const today = todayIST();
  const wantedDate = (fast || wanted > today) && wanted ? wanted : fast ? today : addDays(today, 2);
  const dayChoices = [
    ...(fast ? [{ day: today, label: t("co.today") }] : []),
    { day: addDays(today, 1), label: t("co.tomorrow") },
    { day: addDays(today, 2), label: formatDateShort(addDays(today, 2)) },
    { day: addDays(today, 3), label: formatDateShort(addDays(today, 3)) },
  ];
  const km = pickup && location && shop.location ? distanceKm(shop.location, location) : null;
  const quote = quoteDelivery(rules, { subtotal: total, km, express: fast });
  const deliveryFee = pickup ? quote.delivery_fee : 0; // null = shop confirms
  const expressFee = pickup ? quote.express_fee : 0;
  const grandTotal = total + (deliveryFee ?? 0) + expressFee;
  // "Add ₹X more for free delivery": only when the bigger-order range would actually lower the charge.
  const bigger = km !== null && total < rules.min_order ? quoteDelivery(rules, { subtotal: rules.min_order, km, express: false }) : null;
  const nudge = bigger && bigger.delivery_fee !== null && deliveryFee !== null && bigger.delivery_fee < deliveryFee ? rules.min_order - total : 0;
  const rupees = (n: number) => formatCurrency(n);
  const directions = shop.location ? mapsLink(shop.location) : shop.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}` : "";
  const allFreeKm = rules.min_order > 0 ? rules.base_free_km : rules.free_km;
  const ruleLines = [
    allFreeKm > 0 ? fill(t("dl.ruleBase"), { km: allFreeKm }) : null,
    rules.min_order > 0 && rules.free_km > rules.base_free_km ? fill(t("dl.ruleMin"), { amt: rupees(rules.min_order), km: rules.free_km }) : null,
    rules.per_km > 0 ? fill(t("dl.rulePerKm"), { amt: rupees(rules.per_km) }) : null,
  ].filter((x): x is string => x !== null);
  const feeLabel = (fee: number | null) => (fee === null ? t("dl.shopConfirms") : fee === 0 ? t("dl.free") : rupees(fee));

  function locate() {
    if (!("geolocation" in navigator)) {
      setLocating("fail");
      return;
    }
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocation({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 });
        setLocating("idle");
      },
      () => setLocating("fail"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }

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
      if (dob && !cleanDob(dob)) return fail(t("co.errDob"));
      if (!cleanWantedDate(wantedDate)) return fail(t("co.errWanted"));
      if (address.trim().length < 5) return fail(t("co.errAddress"));
    }
    return true;
  }
  function fail(msg: string) {
    setError(msg);
    return false;
  }

  const trackPath = (tok: string) => `/track/${encodeURIComponent(shop.slug)}/${tok}`;

  function waLink(tok: string): string {
    const message = buildCustomerRequestMessage(shop.name, {
      name: name.trim(),
      phone,
      address: address.trim(),
      pickup,
      note: note.trim(),
      lines: chosen.map((s) => ({ name: s.item_name, service: s.service_type, qty: qty[s.id], price: s.price })),
      express: fast,
      location: pickup ? location : null,
      distanceKm: km,
      deliveryFee,
      expressFee,
      wantedDate,
      photoCount: photos.length,
      trackUrl: tok ? window.location.origin + trackPath(tok) : undefined,
    });
    return getWhatsAppUrl(shop.phone, message);
  }

  /**
   * Save the request in the shop's app so staff see it even if WhatsApp is never sent. Never blocks WhatsApp.
   * Returns the order's tracking token, or null when it could not be saved.
   */
  async function saveRequest(historyId: string): Promise<string | null> {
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
          express: fast,
          location: pickup ? location : null,
          note: note.trim(),
          items: chosen.map((s) => ({ service_id: s.id, qty: qty[s.id] })),
          dob: dob || null,
          wanted_date: wantedDate,
          photos: photos.map((p) => p.url),
        }),
      });
      if (!res.ok) return null;
      const j: { token: string; photos: number } = await res.json();
      setPhotosLost(j.photos < photos.length);
      setRequestToken(historyId, j.token);
      setToken(j.token);
      setSaved(true);
      return j.token;
    } catch {
      return null;
    }
  }

  async function send() {
    if (sending) return;
    setSending(true);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ name: name.trim(), phone, address: address.trim(), location, dob }));
    } catch {
      /* private mode: fine */
    }
    // Remember it on this phone so "Your orders" can offer "Order again" (WhatsApp may still be unsent, that is fine).
    const historyId = newRequestId();
    rememberRequest({
      kind: "request",
      id: historyId,
      slug: shop.slug,
      at: new Date().toISOString(),
      pickup,
      express: fast,
      total: grandTotal,
      lines: chosen.map((s) => ({ service_id: s.id, item_name: s.item_name, service_type: s.service_type, qty: qty[s.id], price: s.price })),
    });
    // Wait for the save (the message carries its tracking link), but never leave the customer stuck on a slow network.
    const tok = await Promise.race([saveRequest(historyId), new Promise<null>((r) => setTimeout(() => r(null), photos.length ? 25000 : 10000))]);
    setSent(true);
    setSending(false);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.location.assign(waLink(tok ?? ""));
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
    setWanted("");
    setPickup(past.pickup);
    setExpress(past.express === true);
    const detailsOk = name.trim().length >= 2 && /^[6-9]\d{9}$/.test(phone) && address.trim().length >= 5;
    go(detailsOk ? 3 : 2);
  }

  function reset() {
    setQty({});
    setNote("");
    setWanted("");
    setPhotos([]);
    setPhotosLost(false);
    setToken("");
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
          {(hasPhone || directions) && (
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
              {directions && (
                <a
                  href={directions}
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
          <section className="glass rounded-3xl border p-6 text-center">
            <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
              <Check className="w-12 h-12" strokeWidth={3} />
            </div>
            <h2 className="text-3xl font-extrabold text-navy mb-3">{t("co.doneTitle")}</h2>
            {saved && (
              <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-700 text-lg font-bold px-4 py-2 mb-4">
                <Check className="w-5 h-5" strokeWidth={3} /> {t("co.saved")}
              </p>
            )}
            <p className="text-xl text-slate-700 leading-relaxed mb-4">{t("co.doneDesc")}</p>
            <p className="flex items-center justify-center gap-2 text-xl font-bold text-navy mb-6">
              <CalendarDays className="w-6 h-6 text-gold-dark" /> {t("co.delivery")} {formatDateShort(wantedDate)}
            </p>
            {photosLost && <p role="alert" className="mb-4 rounded-xl bg-amber-50 text-amber-900 text-lg p-3">{t("co.photosLost")}</p>}
            {token && (
              <a
                href={trackPath(token)}
                className="mb-3 flex items-center justify-center gap-3 w-full rounded-2xl bg-primary text-white text-xl font-bold py-5 active:scale-[0.99]"
              >
                <PackageSearch className="w-7 h-7" /> {t("co.trackLive")}
              </a>
            )}
            <a
              href={waLink(token)}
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
          <section className="glass rounded-3xl border overflow-hidden">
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
                  <label htmlFor="co-dob" className={labelCls}>{t("co.dob")}</label>
                  <input
                    id="co-dob"
                    type="date"
                    className={cn(fieldCls, "min-h-16 appearance-none")}
                    min="1900-01-01"
                    max={addDays(today, -1)}
                    autoComplete="bday"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                  />
                  <p className="mt-2 text-base text-slate-600">🎂 {t("co.dobHint")}</p>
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

                  {/* Home pick & drop: charge rules, location, Normal / Fast */}
                  {pickup && (
                    <div className="mt-3 rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 space-y-4">
                      {ruleLines.length > 0 && (
                        <ul className="space-y-1 text-base text-slate-700">
                          {ruleLines.map((line) => (
                            <li key={line} className="flex items-start gap-2">
                              <Check className="w-5 h-5 mt-0.5 text-emerald-600 shrink-0" strokeWidth={3} /> {line}
                            </li>
                          ))}
                        </ul>
                      )}

                      <div>
                        {location ? (
                          <div className="flex items-center gap-3 rounded-xl bg-white border border-slate-200 px-3 py-3">
                            <span className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                              <MapPin className="w-5 h-5" />
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-lg font-bold text-navy leading-tight">{t("dl.locationOk")}</p>
                              {km !== null && <p className="text-base text-slate-600">{fill(t("dl.away"), { km })}</p>}
                            </div>
                            <button
                              type="button"
                              onClick={locate}
                              disabled={locating === "busy"}
                              className="shrink-0 text-base font-bold text-primary underline underline-offset-4 cursor-pointer disabled:opacity-50"
                            >
                              {locating === "busy" ? <LoaderCircle className="w-5 h-5 animate-spin" /> : t("dl.locationAgain")}
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={locate}
                              disabled={locating === "busy"}
                              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-navy text-white text-lg font-bold px-3 py-4 active:scale-[0.99] disabled:opacity-70 cursor-pointer"
                            >
                              {locating === "busy" ? <LoaderCircle className="w-6 h-6 animate-spin shrink-0" /> : <LocateFixed className="w-6 h-6 shrink-0" />}
                              {locating === "busy" ? t("dl.locating") : t("dl.useLocation")}
                            </button>
                            <p className="mt-2 text-base text-slate-600">{t("dl.useLocationHint")}</p>
                          </>
                        )}
                        {locating === "fail" && <p role="alert" className="mt-2 rounded-xl bg-amber-50 text-amber-900 text-base p-3">{t("dl.locationFail")}</p>}
                        {quote.out_of_range && km !== null && (
                          <p className="mt-2 rounded-xl bg-amber-50 text-amber-900 text-base p-3">{fill(t("dl.tooFar"), { km, max: rules.max_km })}</p>
                        )}
                      </div>

                      {rules.express_enabled && (
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { value: false, label: t("dl.normal"), desc: t("dl.normalDesc"), price: "" },
                            { value: true, label: t("dl.fast"), desc: t("dl.fastDesc"), price: rules.express_fee > 0 ? `+ ${rupees(rules.express_fee)}` : "" },
                          ].map((o) => (
                            <button
                              key={String(o.value)}
                              type="button"
                              onClick={() => setExpress(o.value)}
                              aria-pressed={express === o.value}
                              className={cn(
                                "rounded-2xl border-2 p-3 text-left cursor-pointer",
                                express === o.value ? "border-primary bg-sky-50" : "border-slate-300 bg-white"
                              )}
                            >
                              <span className="flex items-center gap-1.5 text-lg font-bold text-navy leading-tight">
                                {o.value && <Zap className="w-5 h-5 text-amber-500 shrink-0" />} {o.label}
                              </span>
                              <span className="block text-sm text-slate-600 mt-1">{o.desc}</span>
                              {o.price && <span className="block text-base font-bold text-navy mt-1">{o.price}</span>}
                            </button>
                          ))}
                        </div>
                      )}

                      {(location || locating === "fail") && (
                        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-lg font-bold text-navy">{t("dl.charge")}</span>
                            <span className={cn("text-xl font-extrabold text-right", deliveryFee === 0 && "text-emerald-600", deliveryFee === null && "text-base text-slate-600")}>
                              {feeLabel(deliveryFee)}
                            </span>
                          </div>
                          {deliveryFee !== null && quote.extra_km > 0 && (
                            <p className="text-sm text-slate-500 text-right">{fill(t("dl.extraKm"), { n: quote.extra_km, amt: rupees(rules.per_km) })}</p>
                          )}
                        </div>
                      )}
                      {nudge > 0 && (
                        <p className="rounded-xl bg-emerald-50 text-emerald-800 text-base font-semibold p-3">{fill(t("dl.addMore"), { amt: rupees(nudge), km: rules.free_km })}</p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <p className={labelCls}>{t("co.wanted")}</p>
                  <div className={cn("grid gap-2", fast ? "grid-cols-4" : "grid-cols-3")}>
                    {dayChoices.map((d) => (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => setWanted(d.day)}
                        aria-pressed={wantedDate === d.day}
                        className={cn(
                          "rounded-2xl border-2 px-1 py-4 text-lg font-bold leading-tight cursor-pointer",
                          wantedDate === d.day ? "border-primary bg-sky-50 text-navy" : "border-slate-300 text-slate-700"
                        )}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="co-wanted" className="block mt-3 mb-1.5 text-base font-semibold text-slate-600">{t("co.otherDate")}</label>
                  <input
                    id="co-wanted"
                    type="date"
                    className={cn(fieldCls, "min-h-16 appearance-none")}
                    min={fast ? today : addDays(today, 1)}
                    max={addDays(today, MAX_DELIVERY_DAYS)}
                    value={wantedDate}
                    onChange={(e) => setWanted(e.target.value)}
                  />
                  <p className="mt-2 text-base text-slate-600">{t("co.wantedHint")}</p>
                </div>

                <div>
                  <p className={labelCls}>{t("co.photos")}</p>
                  <PhotoGrid photos={photos} onRemove={(id) => setPhotos((l) => l.filter((p) => p.id !== id))} className="mb-3 gap-3" />
                  <AddPhotoButton
                    room={MAX_CUSTOMER_PHOTOS - photos.length}
                    label={t("co.addPhoto")}
                    onError={setPhotoError}
                    onAdd={(urls) => {
                      setPhotoError("");
                      setPhotos((l) => [...l, ...urls.map((url) => ({ id: newRequestId(), url }))].slice(0, MAX_CUSTOMER_PHOTOS));
                    }}
                    className="w-full rounded-2xl border-2 border-dashed border-slate-400 text-navy text-lg font-bold px-3 py-4"
                  />
                  {photoError && <p role="alert" className="mt-2 rounded-xl bg-red-50 text-red-700 text-base p-3">{photoError}</p>}
                  <p className="mt-2 text-base text-slate-600">{t("co.photosHint")}</p>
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
                  {pickup && (
                    <>
                      <div className="flex items-center justify-between gap-3 p-4">
                        <p className="text-xl font-bold">{t("dl.clothes")}</p>
                        <p className="text-xl font-bold shrink-0">{rupees(total)}</p>
                      </div>
                      <div className="flex items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <p className="text-xl font-bold leading-tight">{t("dl.charge")}</p>
                          {km !== null && <p className="text-base text-slate-500">{fill(t("dl.away"), { km })}</p>}
                        </div>
                        <p className={cn("text-xl font-bold shrink-0", deliveryFee === 0 && "text-emerald-600", deliveryFee === null && "text-base text-slate-600")}>{feeLabel(deliveryFee)}</p>
                      </div>
                      {expressFee > 0 && (
                        <div className="flex items-center justify-between gap-3 p-4">
                          <p className="text-xl font-bold flex items-center gap-1.5"><Zap className="w-5 h-5 text-amber-500 shrink-0" /> {t("dl.fast")}</p>
                          <p className="text-xl font-bold shrink-0">{rupees(expressFee)}</p>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex items-center justify-between p-4 bg-slate-50 rounded-b-2xl">
                    <p className="text-xl font-bold">{t("co.estTotal")}</p>
                    <p className="text-2xl font-extrabold text-navy">{formatCurrency(grandTotal)}</p>
                  </div>
                </div>
                <p className="text-base text-slate-600 mt-2 mb-5">{t("co.estNote")}</p>

                <div className="rounded-2xl border-2 border-slate-200 p-4 text-lg space-y-1">
                  <p className="font-bold text-xl">{name}</p>
                  <p>{phone}</p>
                  <p className="text-slate-600">
                    {pickup ? t("co.pickup") : t("co.dropoff")}
                    {fast && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 text-sm font-bold px-2 py-0.5 align-middle"><Zap className="w-4 h-4" /> {t("dl.fastTag")}</span>}
                  </p>
                  <p className="text-slate-600">{address}</p>
                  <p className="flex items-center gap-2 font-bold text-navy pt-1">
                    <CalendarDays className="w-5 h-5 text-gold-dark shrink-0" /> {t("co.delivery")} {formatDateShort(wantedDate)}
                  </p>
                  <PhotoGrid photos={photos} className="pt-2" />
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
        <div className="fixed inset-x-0 bottom-0 z-20 glass-bar border-t">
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
