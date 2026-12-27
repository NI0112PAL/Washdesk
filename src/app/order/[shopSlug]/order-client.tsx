"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarCheck, Check, History, Home, LoaderCircle, LocateFixed, MapPin, MessageCircle, Minus, Phone, Plus, Store as StoreIcon, Zap } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { GarmentIcon } from "@/components/ui/garment-icon";
import { InstallAppButton } from "@/components/pwa/install-button";
import { MyOrders } from "@/components/customer/my-orders";
import { newRequestId, saveRequest as rememberRequest, type SavedRequest } from "@/lib/customer-history";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/translations";
import { buildCustomerRequestMessage } from "@/lib/messages";
import { addDays, birthDate, earliestDay, formatDay, monthNames } from "@/lib/order-dates";
import { distanceKm, fill, isLatLng, mapsLink, quoteDelivery, type LatLng } from "@/lib/delivery";
import { formatCurrency, getWhatsAppUrl } from "@/lib/utils";
import { usePublicShop } from "@/lib/data/use-public-shop";
import { SERVICE_TYPES, type PublicStorePayload, type ServiceType } from "@/lib/types/database";

const SAVED_KEY = "washdesk_customer";
const LOCALES: Locale[] = ["en", "hi", "gu"];
const DAY_CHOICES = 6;
const NO_BIRTHDAY = { d: "", m: "", y: "" };

export function OrderNotFound() {
  const { t } = useLanguage();
  return (
    <div className="wo wo-none">
      <h1>{t("co.notFound")}</h1>
      <p>{t("co.notFoundDesc")}</p>
    </div>
  );
}

/** Big, plain, one-thing-at-a-time ordering screen. Large text and tap targets for elders and kids. */
export function OrderClient({ data }: { data: PublicStorePayload }) {
  const { shop, services, sample } = usePublicShop(data);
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
  const [birth, setBirth] = useState(NO_BIRTHDAY);
  const [wantedDay, setWantedDay] = useState(""); // "" = as early as possible
  const [service, setService] = useState<ServiceType | null>(null); // open tab of the price list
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
        if (isLatLng(saved.location)) setLocation(saved.location);
        const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(saved.dob ?? ""));
        if (b) setBirth({ y: b[1], m: String(Number(b[2])), d: String(Number(b[3])) });
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      /* ignore broken storage */
    }
  }, []);

  // Items picked on the shop's website arrive as ?items=<serviceId>:<qty>,... and pre-fill the cart.
  useEffect(() => {
    const items = new URLSearchParams(window.location.search).get("items");
    if (!items) return;
    const next: Record<string, number> = {};
    for (const part of items.split(",").slice(0, 100)) {
      const cut = part.lastIndexOf(":");
      const id = part.slice(0, cut);
      const n = Math.min(99, Math.floor(Number(part.slice(cut + 1))));
      if (n > 0 && services.some((s) => s.id === id)) next[id] = n;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Object.keys(next).length) setQty(next);
  }, [services]);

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
  const km = pickup && location && shop.location ? distanceKm(shop.location, location) : null;
  const quote = quoteDelivery(rules, { subtotal: total, km, express: fast });
  const deliveryFee = pickup ? quote.delivery_fee : 0; // null = shop confirms
  const expressFee = pickup ? quote.express_fee : 0;
  const grandTotal = total + (deliveryFee ?? 0) + expressFee;
  // "Add ₹X more for free delivery": only when the bigger-order range would actually lower the charge.
  const bigger = km !== null && total < rules.min_order ? quoteDelivery(rules, { subtotal: rules.min_order, km, express: false }) : null;
  const nudge = bigger && bigger.delivery_fee !== null && deliveryFee !== null && bigger.delivery_fee < deliveryFee ? rules.min_order - total : 0;
  // Fast brings the first possible day forward; a later day the customer picked stays picked.
  const firstDay = earliestDay(fast);
  const deliveryDay = wantedDay > firstDay ? wantedDay : firstDay;
  const dayChoices = Array.from({ length: DAY_CHOICES }, (_, i) => addDays(firstDay, i));
  if (!dayChoices.includes(deliveryDay)) dayChoices[DAY_CHOICES - 1] = deliveryDay;
  const dob = birthDate(birth.d, birth.m, birth.y);
  const openGroup = groups.find((g) => g.type === service) ?? groups[0];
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
      if (name.trim().length < 2) return fail(t("co.errName"), "co-name");
      if (!/^[6-9]\d{9}$/.test(phone)) return fail(t("co.errPhone"), "co-phone");
      if (dob === null) return fail(t("co.errDob"), "co-dob-d");
      if (pickup && address.trim().length < 5) return fail(t("co.errAddress"), "co-address");
    }
    return true;
  }
  function fail(msg: string, fieldId?: string) {
    setError(msg);
    if (fieldId) document.getElementById(fieldId)?.focus();
    return false;
  }

  function waLink(): string {
    const message = buildCustomerRequestMessage(shop.name, {
      name: name.trim(),
      phone,
      address: pickup ? address.trim() : "",
      pickup,
      note: note.trim(),
      deliveryDate: deliveryDay,
      lines: chosen.map((s) => ({ name: s.item_name, service: s.service_type, qty: qty[s.id], price: s.price })),
      express: fast,
      location: pickup ? location : null,
      distanceKm: km,
      deliveryFee,
      expressFee,
    });
    return getWhatsAppUrl(shop.phone, message);
  }

  /** Save the request in the shop's app so staff see it even if WhatsApp is never sent. Never blocks WhatsApp. */
  async function saveRequest(): Promise<boolean> {
    const body = {
      slug: shop.slug,
      name: name.trim(),
      phone,
      address: pickup ? address.trim() : "",
      dob: dob ?? "",
      delivery_date: deliveryDay,
      pickup,
      express: fast,
      location: pickup ? location : null,
      note: note.trim(),
      items: chosen.map((s) => ({ service_id: s.id, qty: qty[s.id] })),
    };
    let ok = false;
    let id: string | undefined;
    try {
      const res = await fetch("/api/order-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      ok = res.ok;
      if (ok) id = (await res.json()).id;
    } catch {
      /* offline: WhatsApp still works */
    }
    if (!sample) return ok;
    try {
      (await import("@/lib/data/demo-repo")).saveDemoRequest(body, id);
      return true;
    } catch {
      return ok;
    }
  }

  async function send() {
    if (sending) return;
    setSending(true);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ name: name.trim(), phone, dob: dob ?? "", address: address.trim(), location }));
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
      express: fast,
      total: grandTotal,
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
    setExpress(past.express === true);
    const detailsOk = name.trim().length >= 2 && /^[6-9]\d{9}$/.test(phone) && (!past.pickup || address.trim().length >= 5);
    go(detailsOk ? 3 : 2);
  }

  function reset() {
    setQty({});
    setNote("");
    setWantedDay("");
    setSent(false);
    setSaved(false);
    setStep(1);
  }

  const callHref = `tel:+91${shop.phone.replace(/\D/g, "").slice(-10)}`;
  const chatHref = getWhatsAppUrl(shop.phone, `Hello ${shop.name}`);
  const thisYear = Number(firstDay.slice(0, 4));

  /** Error, Back and Next / Send: under the summary on a wide screen, in the bar at the bottom on a phone. */
  const actions = (
    <>
      {error && <p role="alert" className="wo-error">{error}</p>}
      {step === 3 && <p className="wo-hint">{t("co.sendHint")}</p>}
      <div className="wo-actions">
        {step > 1 && (
          <button type="button" className="wo-back" onClick={() => go((step - 1) as 1 | 2)} aria-label={t("common.back")}>
            <ArrowLeft size={26} />
          </button>
        )}
        {step < 3 ? (
          <button type="button" className="wo-btn wo-gold" onClick={() => validate(step as 1 | 2) && go((step + 1) as 2 | 3)}>
            {t("co.next")} <ArrowRight size={24} />
          </button>
        ) : (
          <button type="button" className="wo-btn wo-wa" disabled={!hasPhone || sending} onClick={send}>
            {sending ? <LoaderCircle size={26} className="animate-spin" /> : <MessageCircle size={26} />} {t("co.sendWa")}
          </button>
        )}
      </div>
    </>
  );

  /** Clothes, charges and total. */
  const bill = (
    <dl className="wo-bill">
      {chosen.map((s) => (
        <div key={s.id}>
          <dt>{qty[s.id]} × {tItem(s.item_name)}<small>{tServiceType(s.service_type)}</small></dt>
          <dd>{rupees(qty[s.id] * s.price)}</dd>
        </div>
      ))}
      {pickup && step > 1 && (
        <>
          <div>
            <dt>{t("dl.charge")}{km !== null && <small>{fill(t("dl.away"), { km })}</small>}</dt>
            <dd data-soft={deliveryFee === null || undefined}>{feeLabel(deliveryFee)}</dd>
          </div>
          {expressFee > 0 && <div><dt>{t("dl.fast")}</dt><dd>{rupees(expressFee)}</dd></div>}
        </>
      )}
      <div className="wo-bill-total"><dt>{t("co.estTotal")}</dt><dd>{rupees(step > 1 ? grandTotal : total)}</dd></div>
    </dl>
  );

  return (
    <div className="wo" lang={locale}>
      <header className="wo-head">
        <div className="wo-head-in">
          <div className="wo-langs" role="group" aria-label="Language">
            {LOCALES.map((l) => (
              <button key={l} type="button" lang={l} onClick={() => setLocale(l)} aria-pressed={locale === l}>{LOCALE_LABELS[l]}</button>
            ))}
          </div>
          <div className="wo-shop">
            <h1>{shop.name}</h1>
            {shop.address && <p>{shop.address}</p>}
          </div>
          {(hasPhone || directions) && (
            <div className="wo-contact">
              {hasPhone && <a href={callHref}><Phone size={20} /> {t("co.callShort")}</a>}
              {hasPhone && <a href={chatHref}><MessageCircle size={20} /> WhatsApp</a>}
              {directions && <a href={directions} target="_blank" rel="noopener noreferrer"><MapPin size={20} /> {t("co.directions")}</a>}
            </div>
          )}
        </div>
      </header>

      <main ref={topRef} className="wo-main" data-sent={sent || undefined}>
        {sent ? (
          <section className="wo-card wo-done">
            <span className="wo-done-tick"><Check size={44} strokeWidth={3} /></span>
            <h2>{t("co.doneTitle")}</h2>
            {saved && <p className="wo-saved"><Check size={20} strokeWidth={3} /> {t("co.saved")}</p>}
            <p>{t("co.doneDesc")}</p>
            <p className="wo-date"><CalendarCheck size={26} /><span>{t("co.deliveryDate")}<b>{formatDay(deliveryDay, locale)}</b></span></p>
            <a className="wo-btn wo-wa" href={waLink()}><MessageCircle size={26} /> {t("co.openAgain")}</a>
            <button type="button" className="wo-btn wo-line" onClick={reset}>{t("co.newOrder")}</button>
            <InstallAppButton variant="ghost" size="lg" labelKey="pwa.installShop" className="wo-install" />
          </section>
        ) : (
          <>
            <div className="wo-flow">
              {step === 1 && (
                <Link className="wo-btn wo-line wo-past-link" href={`/order/${encodeURIComponent(shop.slug)}/my`}>
                  <History size={22} /> <span>{t("po.link")}</span> <ArrowRight size={22} />
                </Link>
              )}
              {step === 1 && <MyOrders slug={shop.slug} onReorder={reorder} />}
              <section className="wo-card">
                <div className="wo-progress">
                  <p>{t("co.step")} {step} {t("co.of")} 3</p>
                  <div aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} data-on={n <= step || undefined} />)}</div>
                </div>

                {/* STEP 1: pick clothes */}
                {step === 1 && (
                  <>
                    <h2>{t("co.s1")}</h2>
                    <p className="wo-lead">{t("co.s1Hint")}</p>
                    {!openGroup ? (
                      <p className="wo-warn">{t("co.noRates")}</p>
                    ) : (
                      <>
                        <div className="wo-tabs" role="group" aria-label={t("co.s1")}>
                          {groups.map((g) => {
                            const n = g.items.reduce((a, s) => a + (qty[s.id] ?? 0), 0);
                            return (
                              <button key={g.type} type="button" aria-pressed={g === openGroup} onClick={() => setService(g.type)}>
                                {tServiceType(g.type)}{n > 0 && <b>{n}</b>}
                              </button>
                            );
                          })}
                        </div>
                        <ul className="wo-items">
                          {openGroup.items.map((s) => {
                            const n = qty[s.id] ?? 0;
                            return (
                              <li key={s.id} data-on={n > 0 || undefined}>
                                <span className="wo-icon"><GarmentIcon name={s.item_name} iconName={s.icon_name} className="w-9 h-9" /></span>
                                <p>{tItem(s.item_name)}<small>{rupees(s.price)}</small></p>
                                <div className="wo-qty">
                                  {n > 0 && (
                                    <>
                                      <button type="button" onClick={() => change(s.id, -1)} aria-label={`${t("co.less")}: ${tItem(s.item_name)}`}><Minus size={22} /></button>
                                      <b>{n}</b>
                                    </>
                                  )}
                                  <button type="button" className="wo-plus" onClick={() => change(s.id, 1)} aria-label={`${t("co.add")}: ${tItem(s.item_name)}`}><Plus size={24} /></button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    )}

                    {/* Escape hatch: people who don't want to tap through anything */}
                    {hasPhone && (
                      <div className="wo-help">
                        <p>{t("co.notSure")}</p>
                        <a className="wo-btn wo-line" href={callHref}><Phone size={20} /> {t("co.call")}</a>
                        <a className="wo-btn wo-line" href={chatHref}><MessageCircle size={20} /> {t("co.chat")}</a>
                      </div>
                    )}
                  </>
                )}

                {/* STEP 2: who, how and when */}
                {step === 2 && (
                  <div className="wo-form" onChange={() => setError("")}>
                    <h2>{t("co.s2")}</h2>
                    <div className="wo-pair">
                      <label>
                        {t("co.name")}
                        <input id="co-name" value={name} autoComplete="name" maxLength={80} onChange={(e) => setName(e.target.value)} />
                      </label>
                      <label>
                        {t("co.phone")}
                        <input
                          id="co-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="9876543210"
                          value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        />
                      </label>
                    </div>

                    <fieldset>
                      <legend>{t("co.dob")}</legend>
                      <div className="wo-dob">
                        <select id="co-dob-d" aria-label={t("co.day")} autoComplete="bday-day" value={birth.d} onChange={(e) => setBirth({ ...birth, d: e.target.value })}>
                          <option value="">{t("co.day")}</option>
                          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                        </select>
                        <select aria-label={t("co.month")} autoComplete="bday-month" value={birth.m} onChange={(e) => setBirth({ ...birth, m: e.target.value })}>
                          <option value="">{t("co.month")}</option>
                          {monthNames(locale).map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                        </select>
                        <select aria-label={t("co.year")} autoComplete="bday-year" value={birth.y} onChange={(e) => setBirth({ ...birth, y: e.target.value })}>
                          <option value="">{t("co.year")}</option>
                          {Array.from({ length: 100 }, (_, i) => <option key={i} value={thisYear - i}>{thisYear - i}</option>)}
                        </select>
                      </div>
                      <p className="wo-hint">{t("co.dobHint")}</p>
                    </fieldset>

                    <fieldset>
                      <legend>{t("co.how")}</legend>
                      <div className="wo-pair">
                        {[
                          { value: true, label: t("co.pickup"), icon: Home },
                          { value: false, label: t("co.dropoff"), icon: StoreIcon },
                        ].map((o) => (
                          <button key={String(o.value)} type="button" className="wo-choice" onClick={() => setPickup(o.value)} aria-pressed={pickup === o.value}>
                            <o.icon size={26} /> <span>{o.label}</span> {pickup === o.value && <Check size={24} strokeWidth={3} />}
                          </button>
                        ))}
                      </div>
                    </fieldset>

                    {/* Home pick & drop only: address, location, charge rules, Normal / Fast */}
                    {pickup && (
                      <div className="wo-home">
                        <label>
                          {t("co.address")}
                          <textarea
                            id="co-address" rows={2} placeholder={t("co.addressHint")} autoComplete="street-address" maxLength={300}
                            value={address} onChange={(e) => setAddress(e.target.value)}
                          />
                        </label>
                        <div>
                          {location ? (
                            <div className="wo-located">
                              <MapPin size={24} />
                              <p>{t("dl.locationOk")}{km !== null && <small>{fill(t("dl.away"), { km })}</small>}</p>
                              <button type="button" className="wo-link" onClick={locate} disabled={locating === "busy"}>
                                {locating === "busy" ? <LoaderCircle size={20} className="animate-spin" /> : t("dl.locationAgain")}
                              </button>
                            </div>
                          ) : (
                            <>
                              <button type="button" className="wo-btn wo-navy" onClick={locate} disabled={locating === "busy"}>
                                {locating === "busy" ? <LoaderCircle size={24} className="animate-spin" /> : <LocateFixed size={24} />}
                                {locating === "busy" ? t("dl.locating") : t("dl.useLocation")}
                              </button>
                              <p className="wo-hint">{t("dl.useLocationHint")}</p>
                            </>
                          )}
                          {locating === "fail" && <p role="alert" className="wo-warn">{t("dl.locationFail")}</p>}
                          {quote.out_of_range && km !== null && <p className="wo-warn">{fill(t("dl.tooFar"), { km, max: rules.max_km })}</p>}
                        </div>
                        {(location || locating === "fail") && (
                          <p className="wo-charge">
                            <span>{t("dl.charge")}{deliveryFee !== null && quote.extra_km > 0 && <small>{fill(t("dl.extraKm"), { n: quote.extra_km, amt: rupees(rules.per_km) })}</small>}</span>
                            <b data-free={deliveryFee === 0 || undefined}>{feeLabel(deliveryFee)}</b>
                          </p>
                        )}
                        {nudge > 0 && <p className="wo-good">{fill(t("dl.addMore"), { amt: rupees(nudge), km: rules.free_km })}</p>}
                        {ruleLines.length > 0 && (
                          <ul className="wo-rules">{ruleLines.map((line) => <li key={line}><Check size={20} strokeWidth={3} /> {line}</li>)}</ul>
                        )}
                        {rules.express_enabled && (
                          <div className="wo-pair">
                            {[
                              { value: false, label: t("dl.normal"), desc: t("dl.normalDesc"), price: "" },
                              { value: true, label: t("dl.fast"), desc: t("dl.fastDesc"), price: rules.express_fee > 0 ? `+ ${rupees(rules.express_fee)}` : "" },
                            ].map((o) => (
                              <button key={String(o.value)} type="button" className="wo-choice" onClick={() => setExpress(o.value)} aria-pressed={express === o.value}>
                                {o.value && <Zap size={24} />}
                                <span>{o.label} {o.price && <b>{o.price}</b>}<small>{o.desc}</small></span>
                                {express === o.value && <Check size={24} strokeWidth={3} />}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <fieldset>
                      <legend>{t("co.when")}</legend>
                      <div className="wo-days">
                        {dayChoices.map((d) => (
                          <button key={d} type="button" onClick={() => setWantedDay(d)} aria-pressed={d === deliveryDay}>{formatDay(d, locale)}</button>
                        ))}
                      </div>
                      <p className="wo-hint">{t("co.whenHint")}</p>
                    </fieldset>

                    <label>
                      {t("co.note")}
                      <input id="co-note" placeholder={t("co.noteHint")} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
                    </label>
                  </div>
                )}

                {/* STEP 3: review */}
                {step === 3 && (
                  <>
                    <h2>{t("co.s3")}</h2>
                    <p className="wo-date"><CalendarCheck size={26} /><span>{t("co.deliveryDate")}<b>{formatDay(deliveryDay, locale)}</b></span></p>
                    {bill}
                    <p className="wo-hint">{t("co.estNote")}</p>
                    <div className="wo-who">
                      <p><b>{name}</b></p>
                      <p>{phone}</p>
                      <p>{pickup ? t("co.pickup") : t("co.dropoff")}{fast && <span className="wo-fast"><Zap size={16} /> {t("dl.fastTag")}</span>}</p>
                      {pickup && <p>{address}</p>}
                      {note && <p>“{note}”</p>}
                      <button type="button" className="wo-link" onClick={() => go(2)}>{t("co.edit")}</button>
                    </div>
                    {!hasPhone && <p className="wo-warn">{t("co.noPhone")}</p>}
                  </>
                )}
              </section>
            </div>

            <aside className="wo-card wo-side" aria-label={t("co.bag")}>
              <h2>{t("co.bag")}{count > 0 && <span>{count} {t("co.items")}</span>}</h2>
              {step === 3 ? (
                <p className="wo-side-total"><span>{t("co.estTotal")}</span><b>{rupees(grandTotal)}</b></p>
              ) : count ? (
                bill
              ) : (
                <p className="wo-lead">{t("co.bagEmpty")}</p>
              )}
              <div>{actions}</div>
              {step === 1 && count === 0 && ruleLines.length > 0 && (
                <ul className="wo-rules">{ruleLines.map((line) => <li key={line}><Check size={20} strokeWidth={3} /> {line}</li>)}</ul>
              )}
            </aside>
          </>
        )}
      </main>

      <footer className="wo-foot">
        {!sent && <InstallAppButton variant="ghost" size="lg" className="wo-install" />}
        <p>{t("common.poweredBy")}</p>
      </footer>

      {!sent && (
        <div className="wo-bar">
          {step === 1 && count > 0 && <p className="wo-bar-sum"><span>{count} {t("co.items")}</span><b>{rupees(total)}</b></p>}
          {actions}
        </div>
      )}
    </div>
  );
}
