"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, History, RotateCcw } from "lucide-react";
import { StatusBadge } from "@/components/ui";
import { useLanguage } from "@/components/providers/language-provider";
import { useSavedOrders, type SavedRequest } from "@/lib/customer-history";
import { formatCurrency, formatDateShort, generateOrderDisplay } from "@/lib/utils";

interface Live {
  order_number: number | null;
  /** An OrderStatus, or "Requested" / "Declined" while there is no order yet. */
  order_status: string;
  delivery_date: string;
}

const COLLAPSED = 3;

/**
 * "Your orders" card of the customer app: tracked orders with live status, and past requests with a
 * one-tap "Order again". Everything comes from this phone's own history; renders nothing when empty.
 */
export function MyOrders({ slug, onReorder }: { slug: string; onReorder: (order: SavedRequest) => void }) {
  const { t, tItem } = useLanguage();
  const all = useSavedOrders();
  const entries = useMemo(() => {
    const mine = all.filter((e) => e.slug === slug).sort((a, b) => b.at.localeCompare(a.at));
    // Sent from this phone and also opened as a tracking link: show it once, as the request (it can be repeated).
    const sent = new Set(mine.flatMap((e) => (e.kind === "request" && e.token ? [e.token] : [])));
    return mine.filter((e) => e.kind === "request" || !sent.has(e.token));
  }, [all, slug]);
  const [showAll, setShowAll] = useState(false);
  const [live, setLive] = useState<Record<string, Live>>({});

  // Live status for the most recent tracked orders. Offline or failing: the last seen status is shown instead.
  const tokenKey = entries
    .flatMap((e) => (e.token ? [e.token] : []))
    .slice(0, 5)
    .join("|");
  useEffect(() => {
    let cancelled = false;
    tokenKey
      .split("|")
      .filter(Boolean)
      .forEach(async (token) => {
        try {
          const res = await fetch(`/api/track-status?slug=${encodeURIComponent(slug)}&token=${encodeURIComponent(token)}`, { cache: "no-store" });
          if (!res.ok || cancelled) return;
          const d: Live = await res.json();
          if (!cancelled) setLive((l) => ({ ...l, [token]: d }));
        } catch {
          /* offline: keep the saved status */
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug, tokenKey]);

  if (entries.length === 0) return null;
  const visible = showAll ? entries : entries.slice(0, COLLAPSED);

  return (
    <section id="orders" className="glass rounded-3xl border p-4 mb-4" aria-label={t("co.myOrders")}>
      <h2 className="flex items-center gap-2 text-2xl font-extrabold text-navy px-1 mb-3">
        <History className="w-6 h-6 text-gold-dark" /> {t("co.myOrders")}
      </h2>
      <ul className="space-y-2">
        {visible.map((e) =>
          e.kind === "track" ? (
            <li key={`t-${e.token}`} className="flex items-center gap-3 rounded-2xl border-2 border-slate-200 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-xl font-bold text-navy leading-tight">{generateOrderDisplay(e.orderNumber)}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StatusBadge status={live[e.token]?.order_status ?? e.status} />
                  {live[e.token] && live[e.token].order_status !== "Delivered" && live[e.token].delivery_date && (
                    <span className="text-base text-slate-600">
                      {t("co.readyBy")} {formatDateShort(live[e.token].delivery_date)}
                    </span>
                  )}
                </div>
              </div>
              <a
                href={`/track/${encodeURIComponent(e.slug)}/${encodeURIComponent(e.token)}`}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-primary text-white text-lg font-bold px-4 py-3 active:scale-95"
              >
                {t("co.track")} <ArrowRight className="w-5 h-5" />
              </a>
            </li>
          ) : (
            <li key={`r-${e.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-slate-200 p-3">
              <div className="min-w-[10rem] flex-1">
                <p className="text-lg font-bold text-navy leading-tight">
                  {e.token && live[e.token]?.order_number ? `${generateOrderDisplay(live[e.token].order_number!)} · ` : ""}
                  {t("co.sentOn")} · {formatDateShort(e.at)}
                </p>
                {e.token && live[e.token] && (
                  <p className="my-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StatusBadge status={live[e.token].order_status} />
                    {live[e.token].delivery_date && !["Delivered", "Declined"].includes(live[e.token].order_status) && (
                      <span className="text-base text-slate-600">
                        {t("co.delivery")} {formatDateShort(live[e.token].delivery_date)}
                      </span>
                    )}
                  </p>
                )}
                <p className="text-base text-slate-600 truncate">
                  {e.lines
                    .slice(0, 3)
                    .map((l) => `${l.qty} × ${tItem(l.item_name)}`)
                    .join(", ")}
                  {e.lines.length > 3 ? "…" : ""}
                </p>
                <p className="text-base font-semibold text-slate-700">≈ {formatCurrency(e.total)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {e.token && (
                  <a
                    href={`/track/${encodeURIComponent(e.slug)}/${encodeURIComponent(e.token)}`}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-primary text-white text-lg font-bold px-3 py-3 active:scale-95"
                  >
                    {t("co.track")} <ArrowRight className="w-5 h-5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onReorder(e)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border-2 border-gold bg-gold-soft text-navy text-lg font-bold px-3 py-3 active:scale-95 cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5" /> {t("co.orderAgain")}
                </button>
              </div>
            </li>
          )
        )}
      </ul>
      {entries.length > COLLAPSED && (
        <button
          type="button"
          onClick={() => setShowAll((s) => !s)}
          className="mt-3 w-full text-lg font-bold text-primary underline underline-offset-4 cursor-pointer"
        >
          {showAll ? t("co.showLess") : `${t("co.showAll")} (${entries.length})`}
        </button>
      )}
    </section>
  );
}
