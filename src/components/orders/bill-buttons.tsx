"use client";

import React, { useEffect, useState } from "react";
import { FileDown, ImageDown, Share2 } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui";
import { billFileName, canvasToPdf, canvasToPng, downloadBlob, drawBill, type BillOrder, type BillShop } from "@/lib/bill";

type Kind = "pdf" | "image" | "share";

/** Bill as PDF or picture. On phones the picture can also be shared straight into a WhatsApp chat. */
export function BillButtons({ shop, order }: { shop: BillShop; order: BillOrder }) {
  const { t, tItem, tServiceType } = useLanguage();
  const toast = useToast();
  const [busy, setBusy] = useState<Kind | null>(null);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    // Only the browser knows if it can share files, so this can't be worked out while rendering on the server.
    const probe = new File(["x"], "bill.png", { type: "image/png" });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanShare(Boolean(navigator.canShare?.({ files: [probe] })));
  }, []);

  async function run(kind: Kind) {
    setBusy(kind);
    try {
      const canvas = await drawBill(shop, order, {
        billNo: t("bill.no"), date: t("common.created"), delivery: t("common.delivery"),
        customer: t("common.customer"), phone: t("common.phone"), item: t("common.item"), qty: t("common.qty"), amount: t("common.amt"),
        clothes: t("dl.clothes"), deliveryCharge: t("dl.charge"), free: t("dl.free"), fast: t("dl.fast"),
        total: t("common.total"), paid: t("common.paid"), balance: t("common.balanceDue"),
        thanks: `${t("print.thankYou")} ${shop.name}!`, itemName: tItem, serviceName: tServiceType,
      });
      if (kind === "pdf") downloadBlob(canvasToPdf(canvas), billFileName(order.order_number, "pdf"));
      else {
        const png = await canvasToPng(canvas);
        const name = billFileName(order.order_number, "png");
        if (kind === "image") downloadBlob(png, name);
        else await navigator.share({ files: [new File([png], name, { type: "image/png" })] });
      }
    } catch (e) {
      // Closing the phone's share sheet is not an error.
      if (!(e instanceof DOMException && e.name === "AbortError")) toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
      {canShare && (
        <Button variant="outline" className="min-[400px]:col-span-2 px-2" loading={busy === "share"} onClick={() => run("share")}><Share2 className="w-4 h-4" /> {t("bill.share")}</Button>
      )}
      <Button variant="outline" className="px-2" loading={busy === "pdf"} onClick={() => run("pdf")}><FileDown className="w-4 h-4" /> {t("bill.pdf")}</Button>
      <Button variant="outline" className="px-2" loading={busy === "image"} onClick={() => run("image")}><ImageDown className="w-4 h-4" /> {t("bill.image")}</Button>
    </div>
  );
}
