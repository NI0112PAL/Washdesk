"use client";

import React, { useEffect, useState } from "react";
import { Copy, Eye, Link2, MessageCircle, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, CardHeader } from "@/components/ui";
import { getOrderPageUrl } from "@/lib/utils";

/** Shop-side: the link/QR a customer uses to order in 3 taps, delivered to the shop's WhatsApp. */
export function OrderLinkCard({ slug, phone }: { slug: string; phone: string }) {
  const { t } = useLanguage();
  const toast = useToast();
  const [url, setUrl] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(getOrderPageUrl(slug, window.location.origin));
  }, [slug]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("share.copied"));
    } catch {
      toast.error(t("common.error"));
    }
  }

  const share = `https://wa.me/?text=${encodeURIComponent(`${t("share.msg")} ${url}`)}`;

  return (
    <Card>
      <CardHeader title={t("share.title")} icon={<Link2 className="w-4 h-4" />} />
      <div className="p-5 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-5 items-start">
        <div className="bg-[#fff] border border-slate-200 rounded-xl p-3 justify-self-center">
          {url ? <QRCodeSVG value={url} size={140} /> : <div className="w-[140px] h-[140px]" />}
        </div>
        <div className="space-y-3 min-w-0">
          <p className="text-sm text-slate-600">{t("share.desc")}</p>
          <p className="text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 break-all">{url}</p>
          {phone.replace(/\D/g, "").length < 10 && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{t("share.needPhone")}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={copy}><Copy className="w-4 h-4" /> {t("share.copy")}</Button>
            <a href={share} target="_blank" rel="noreferrer">
              <Button size="sm" variant="success"><MessageCircle className="w-4 h-4" /> {t("share.whatsapp")}</Button>
            </a>
            <a href={`/order/${slug}`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline"><Eye className="w-4 h-4" /> {t("share.preview")}</Button>
            </a>
            <a href={`/poster/${slug}`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline"><Printer className="w-4 h-4" /> {t("share.print")}</Button>
            </a>
          </div>
        </div>
      </div>
    </Card>
  );
}
