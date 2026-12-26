"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Banknote, Camera, CheckCircle, MessageCircle, Printer, Sparkles, Truck } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Input, Modal } from "@/components/ui";
import { cn, formatCurrency, generateOrderDisplay } from "@/lib/utils";
import type { Order, OrderStatus, PaymentMethod } from "@/lib/types/database";
import type { TranslationKey } from "@/lib/i18n/translations";

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { Received: "Processing", Processing: "Ready", Ready: "Delivered" };
const LABEL: Record<string, TranslationKey> = { Received: "orders.startWash", Processing: "orders.markReady", Ready: "orders.deliver" };
const ICON: Record<string, React.ReactNode> = {
  Received: <Sparkles className="w-4 h-4" />,
  Processing: <CheckCircle className="w-4 h-4" />,
  Ready: <Truck className="w-4 h-4" />,
};

export function useOrderActions(onChanged: () => void) {
  const { repo } = useApp();
  const { t } = useLanguage();
  const toast = useToast();

  async function advance(order: Order) {
    const next = NEXT[order.order_status];
    if (!next) return;
    try {
      await repo.updateOrderStatus(order.id, next);
      toast.success(`${generateOrderDisplay(order.order_number)} → ${t(`status.${next}` as TranslationKey)}`);
      if (next === "Ready") {
        // stores with a WhatsApp API key notify automatically; otherwise staff taps the WhatsApp button
        repo.notifyCustomer(order.id, "ready").then((r) => r.method === "api" && toast.info(t("toast.customerNotified"))).catch(() => {});
      }
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  async function whatsapp(order: Order) {
    // open synchronously so popup blockers allow it, then point it at the link
    const win = window.open("", "_blank");
    try {
      const r = await repo.notifyCustomer(order.id, order.order_status === "Ready" ? "ready" : "update");
      if (r.method === "api") {
        win?.close();
        toast.success(t("toast.customerNotified"));
      } else if (r.waUrl && win) {
        win.location.href = r.waUrl;
      }
    } catch (e) {
      win?.close();
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  return { advance, whatsapp };
}

export function PaymentModal({
  order,
  open,
  onClose,
  onDone,
  deliverAfter,
}: {
  order: Order;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  deliverAfter?: boolean;
}) {
  const { repo } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [amount, setAmount] = useState(String(order.balance_amount));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [busy, setBusy] = useState(false);

  const value = parseFloat(amount);
  const invalid = !(value > 0) || value > order.balance_amount;

  async function submit() {
    setBusy(true);
    try {
      await repo.recordPayment(order.id, value, method);
      if (deliverAfter && value >= order.balance_amount) await repo.updateOrderStatus(order.id, "Delivered");
      toast.success(t("toast.paymentRecorded"));
      onDone();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("orders.recordPayment")}
      footer={
        <>
          <Button variant="outline" className="flex-1" onClick={onClose}>{t("common.cancel")}</Button>
          <Button className="flex-1" onClick={submit} loading={busy} disabled={invalid}>
            <Banknote className="w-4 h-4" /> {t("orders.recordPayment")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex justify-between text-sm">
          <span className="text-slate-600">{generateOrderDisplay(order.order_number)} · {order.customer?.name}</span>
          <span className="font-semibold text-red-600">{t("orders.balance")}: {formatCurrency(order.balance_amount)}</span>
        </div>
        <Input
          label={t("orders.paymentAmount")}
          type="number"
          inputMode="decimal"
          min={1}
          max={order.balance_amount}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={value > order.balance_amount ? t("orders.overpay") : undefined}
          autoFocus
        />
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setAmount(String(order.balance_amount))}>{t("orders.fullAmount")}</Button>
          <Button size="sm" variant="outline" onClick={() => setAmount(String(Math.ceil(order.balance_amount / 2)))}>50%</Button>
        </div>
        <div>
          <p className="text-sm font-medium text-slate-700 mb-1.5">{t("orders.method")}</p>
          <div className="grid grid-cols-3 gap-2">
            {(["cash", "upi", "card"] as PaymentMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={cn(
                  "h-10 rounded-xl border text-sm font-medium cursor-pointer",
                  method === m ? "border-primary bg-primary/10 text-primary" : "border-slate-300 text-slate-600 hover:bg-slate-50"
                )}
              >
                {t(`method.${m}` as TranslationKey)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** Next-step button, pay, print and WhatsApp for an order, honoring the user's permissions. */
export function OrderActions({ order, onChanged, size = "sm", className }: { order: Order; onChanged: () => void; size?: "sm" | "md"; className?: string }) {
  const { can, locked } = useApp();
  const { t } = useLanguage();
  const { advance, whatsapp } = useOrderActions(onChanged);
  const [payOpen, setPayOpen] = useState(false);
  const [deliverAfterPay, setDeliverAfterPay] = useState(false);
  const [warn, setWarn] = useState(false);
  const [photoWarn, setPhotoWarn] = useState(false);

  const next = NEXT[order.order_status];
  const canStatus = can("orders.updateStatus", order.shop_id) && !locked;
  // Pick & drop clothes go to someone's door: remind staff to photograph them first.
  const needsPhoto = next === "Delivered" && order.pickup === true && !order.drop_photos;

  function proceed() {
    if (next === "Delivered" && order.balance_amount > 0) setWarn(true);
    else void advance(order);
  }

  const canPay = can("payments.record", order.shop_id) && !locked && order.balance_amount > 0;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {next && canStatus && (
        <Button
          size={size}
          className={order.order_status === "Processing" ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20" : ""}
          onClick={() => (needsPhoto ? setPhotoWarn(true) : proceed())}
        >
          {ICON[order.order_status]} {t(LABEL[order.order_status])}
        </Button>
      )}
      {canPay && (
        <Button size={size} variant="outline" onClick={() => { setDeliverAfterPay(false); setPayOpen(true); }}>
          <Banknote className="w-4 h-4" /> {t("orders.markPaid")}
        </Button>
      )}
      <Link href={`/orders/${order.id}/print`} aria-label={t("common.print")}>
        <Button size={size} variant="ghost" className="px-2.5"><Printer className="w-4 h-4" /></Button>
      </Link>
      <Button size={size} variant="ghost" className="px-2.5 text-emerald-700 hover:bg-emerald-50" onClick={() => whatsapp(order)} aria-label="WhatsApp">
        <MessageCircle className="w-4 h-4" />
      </Button>

      {payOpen && (
        <PaymentModal order={order} open onClose={() => setPayOpen(false)} onDone={onChanged} deliverAfter={deliverAfterPay} />
      )}

      <Modal
        open={photoWarn}
        onClose={() => setPhotoWarn(false)}
        title={t("photo.missingTitle")}
        className="sm:max-w-md"
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => { setPhotoWarn(false); proceed(); }}>{t("orders.deliverAnyway")}</Button>
            {/* a full page load, so it also scrolls when this order is already open */}
            <a href={`/orders/${order.id}#photos`} className="flex-1" onClick={() => { setPhotoWarn(false); document.getElementById("photos")?.scrollIntoView({ block: "center" }); }}>
              <Button className="w-full"><Camera className="w-4 h-4" /> {t("photo.add")}</Button>
            </a>
          </>
        }
      >
        <p className="text-sm text-slate-600">{t("photo.missingMsg")}</p>
      </Modal>

      <Modal
        open={warn}
        onClose={() => setWarn(false)}
        title={t("orders.dueWarningTitle")}
        className="sm:max-w-md"
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => { setWarn(false); advance(order); }}>{t("orders.deliverAnyway")}</Button>
            {canPay && (
              <Button className="flex-1" onClick={() => { setWarn(false); setDeliverAfterPay(true); setPayOpen(true); }}>
                {t("orders.collectDeliver")}
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-slate-600">{t("orders.dueWarning").replace("{amount}", formatCurrency(order.balance_amount))}</p>
      </Modal>
    </div>
  );
}
