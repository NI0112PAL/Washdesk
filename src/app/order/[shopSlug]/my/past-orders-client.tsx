"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileText, LoaderCircle, MessageCircle, Phone, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import { MyOrders } from "@/components/customer/my-orders";
import { useLanguage } from "@/components/providers/language-provider";
import { StatusBadge } from "@/components/ui";
import { getOrdersKey, setOrdersKey } from "@/lib/customer-history";
import { usePublicShop } from "@/lib/data/use-public-shop";
import { fill } from "@/lib/delivery";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/translations";
import { formatCurrency, formatDateShort, generateOrderDisplay, getWhatsAppUrl } from "@/lib/utils";
import type { PastOrders, PublicStorePayload } from "@/lib/types/database";

const LOCALES: Locale[] = ["en", "hi", "gu"];
const PAGE = 10;

type Line = { service_id?: string; item_name: string; service_type: string; qty: number };
type State = { at: "loading" } | { at: "none"; bad?: boolean } | { at: "failed" } | { at: "ready"; data: PastOrders };

/** null = the link is not valid; throws when it could not be checked (offline, server down). */
async function loadOrders(slug: string, key: string, sample?: boolean): Promise<PastOrders | null> {
  if (sample) return (await import("@/lib/data/demo-repo")).findDemoPastOrders(key);
  const res = await fetch("/api/my-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, key }) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Could not load orders");
  return res.json();
}

/**
 * All orders of one customer. It opens only with the private link the shop sends to the customer's own WhatsApp
 * (…/my#<secret>); this phone then remembers it. Without the link it explains how to get one.
 */
export function PastOrdersClient({ data }: { data: PublicStorePayload }) {
  const { shop, services, sample } = usePublicShop(data);
  const slug = data.shop.slug;
  const isSample = data.sample;
  const { t, tItem, locale, setLocale } = useLanguage();
  const router = useRouter();
  const [state, setState] = useState<State>({ at: "loading" });
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState("");

  const open = useCallback(async () => {
    const fromLink = window.location.hash.slice(1);
    const key = fromLink || getOrdersKey(slug);
    if (!key) return setState({ at: "none" });
    setState({ at: "loading" });
    try {
      const orders = await loadOrders(slug, key, isSample);
      if (!orders) {
        // A broken link must not make this phone forget a good one.
        if (getOrdersKey(slug) === key) setOrdersKey(slug, null);
        return setState({ at: "none", bad: true });
      }
      // Once remembered, take the secret out of the address bar, so a shared screenshot or copied address does not carry it.
      if (fromLink && setOrdersKey(slug, key)) window.history.replaceState(window.history.state, "", window.location.pathname);
      setState({ at: "ready", data: orders });
    } catch {
      setState({ at: "failed" });
    }
  }, [slug, isSample]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the link and the saved key exist only in the browser
    void open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [open]);

  const orderHref = `/order/${encodeURIComponent(slug)}`;
  const hasPhone = shop.phone.replace(/\D/g, "").length >= 10;

  /** Opens the order page with the same clothes, at today's rates. */
  function orderAgain(lines: Line[]) {
    const qty = new Map<string, number>();
    for (const l of lines) {
      const s = services.find((x) => x.id === l.service_id) ?? services.find((x) => x.item_name === l.item_name && x.service_type === l.service_type);
      if (s) qty.set(s.id, Math.min(99, (qty.get(s.id) ?? 0) + l.qty));
    }
    if (qty.size === 0) return setError(t("co.errReorder"));
    router.push(`${orderHref}?items=${[...qty].map(([id, n]) => `${id}:${n}`).join(",")}`);
  }

  function forget() {
    setOrdersKey(slug, null);
    window.history.replaceState(window.history.state, "", window.location.pathname);
    setShown(PAGE);
    setState({ at: "none" });
  }

  const clothes = (lines: Line[]) => lines.map((l) => `${l.qty} × ${tItem(l.item_name)}`).join(", ");
  const day = (d: string) => `${formatDateShort(d)} ${new Date(d).getFullYear()}`;
  const again = (lines: Line[]) => (
    <button type="button" className="wo-btn wo-gold" onClick={() => orderAgain(lines)}><RotateCcw size={20} /> {t("co.orderAgain")}</button>
  );

  return (
    <div className="wo wo-my" lang={locale}>
      <header className="wo-head">
        <div className="wo-head-in">
          <div className="wo-langs" role="group" aria-label="Language">
            {LOCALES.map((l) => (
              <button key={l} type="button" lang={l} onClick={() => setLocale(l)} aria-pressed={locale === l}>{LOCALE_LABELS[l]}</button>
            ))}
          </div>
          <div className="wo-shop">
            <h1>{t("co.myOrders")}</h1>
            <p>{shop.name}</p>
          </div>
          <div className="wo-contact">
            <Link href={orderHref}><Plus size={20} /> {t("co.newOrderShort")}</Link>
            {hasPhone && <a href={`tel:+91${shop.phone.replace(/\D/g, "").slice(-10)}`}><Phone size={20} /> {t("co.callShort")}</a>}
          </div>
        </div>
      </header>

      <main className="wo-main">
        {error && <p role="alert" className="wo-error">{error}</p>}

        {state.at === "loading" && <p className="wo-card wo-wait" role="status"><LoaderCircle size={28} className="animate-spin" /> {t("po.loading")}</p>}

        {state.at === "failed" && (
          <section className="wo-card wo-ask">
            <h2>{t("po.failed")}</h2>
            <button type="button" className="wo-btn wo-gold" onClick={() => void open()}><RotateCcw size={22} /> {t("po.retry")}</button>
          </section>
        )}

        {state.at === "none" && (
          <>
            <section className="wo-card wo-ask">
              {state.bad && <p role="alert" className="wo-warn">{t("po.badLink")}</p>}
              <h2>{t("po.askTitle")}</h2>
              <p>{t("po.askDesc")}</p>
              {hasPhone && (
                <a className="wo-btn wo-wa" href={getWhatsAppUrl(shop.phone, `Hello ${shop.name}, please send me the link to all my orders.`)}>
                  <MessageCircle size={26} /> {t("po.askBtn")}
                </a>
              )}
              <p className="wo-safe"><ShieldCheck size={22} /> {t("po.safe")}</p>
              {sample && (
                <button type="button" className="wo-link" onClick={() => void import("@/lib/data/demo-repo").then((m) => { window.location.hash = m.DEMO_SAMPLE_ORDERS_KEY; })}>
                  {t("po.sample")}
                </button>
              )}
            </section>
            {/* What this phone itself remembers needs no link */}
            <MyOrders slug={slug} onReorder={(o) => orderAgain(o.lines)} />
          </>
        )}

        {state.at === "ready" && (
          <>
            <p className="wo-my-who">
              <b>{state.data.name}</b>
              <button type="button" className="wo-link" onClick={forget}>{t("po.forget")}</button>
            </p>

            {state.data.orders.length + state.data.requests.length === 0 && <p className="wo-card">{t("po.empty")}</p>}

            <ul className="wo-past">
              {state.data.requests.map((r) => (
                <li key={r.id} className="wo-card">
                  <div className="wo-past-top"><h2>{t("co.sentOn")}</h2><span className="wo-pending">{t("po.waiting")}</span></div>
                  <p className="wo-hint">{day(r.created_at)}</p>
                  <p>{clothes(r.items)}</p>
                  <p className="wo-past-sum"><b>≈ {formatCurrency(r.total)}</b></p>
                </li>
              ))}
              {state.data.orders.slice(0, shown).map((o) => (
                <li key={o.token} className="wo-card">
                  <div className="wo-past-top"><h2>{generateOrderDisplay(o.order_number)}</h2><StatusBadge status={o.order_status} /></div>
                  <p className="wo-hint">
                    {day(o.created_at)}
                    {o.shop !== shop.name && ` · ${o.shop}`}
                    {o.order_status !== "Delivered" && ` · ${t("co.readyBy")} ${formatDateShort(o.delivery_date)}`}
                  </p>
                  <p>{clothes(o.items)}</p>
                  <p className="wo-past-sum">
                    <b>{formatCurrency(o.total_amount)}</b>
                    {o.balance_amount > 0
                      ? <span className="wo-due">{fill(t("po.due"), { amt: formatCurrency(o.balance_amount) })}</span>
                      : <span className="wo-paid">{t("po.paid")}</span>}
                  </p>
                  <div className="wo-pair">
                    <Link className="wo-btn wo-line" href={`/track/${encodeURIComponent(o.slug)}/${encodeURIComponent(o.token)}`}><FileText size={20} /> {t("po.bill")}</Link>
                    {again(o.items)}
                  </div>
                </li>
              ))}
            </ul>
            {state.data.orders.length > shown && (
              <button type="button" className="wo-btn wo-line wo-more" onClick={() => setShown((n) => n + PAGE)}>
                {t("po.more")} ({state.data.orders.length - shown})
              </button>
            )}
          </>
        )}
        <Link className="wo-link wo-my-back" href={orderHref}><ArrowLeft size={20} /> {t("po.back")}</Link>
      </main>

      <footer className="wo-foot"><p>{t("common.poweredBy")}</p></footer>
    </div>
  );
}
