"use client";

import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { MessageCircle, Printer } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { Logo } from "@/components/ui";
import { getOrderPageUrl } from "@/lib/utils";

/** A4 poster: big QR + plain words in all three languages, to stick on the shop counter or door. */
export function PosterClient({ name, slug }: { name: string; slug: string }) {
  const { t } = useLanguage();
  const [url, setUrl] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(getOrderPageUrl(slug, window.location.origin));
  }, [slug]);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white flex flex-col items-center py-6 px-4">
      <style>{`@media print { @page { size: A4; margin: 12mm; } body { width: auto; font-size: 16px; } }`}</style>
      <button
        onClick={() => window.print()}
        className="no-print mb-6 inline-flex items-center gap-2 rounded-xl bg-primary text-white px-6 py-3 text-lg font-bold cursor-pointer"
      >
        <Printer className="w-5 h-5" /> {t("share.print")}
      </button>

      <div className="bg-white w-full max-w-[210mm] rounded-3xl border-8 border-gold p-10 text-center shadow-lg print:shadow-none print:rounded-none">
        <h1 className="text-5xl font-extrabold text-navy leading-tight">{name}</h1>
        <div className="mx-auto mt-4 h-1.5 w-40 rounded-full bg-gold" />
        <p className="mt-6 text-4xl font-extrabold text-primary-dark">Scan to order · ऑर्डर के लिए स्कैन करें · ઓર્ડર માટે સ્કેન કરો</p>
        <div className="my-8 flex justify-center">{url && <QRCodeSVG value={url} size={380} level="M" marginSize={2} />}</div>
        <p className="text-2xl text-slate-700 font-semibold">Open phone camera and point at this code</p>
        <p className="text-2xl text-slate-700 font-semibold">फ़ोन का कैमरा खोलकर इस कोड पर रखें</p>
        <p className="text-2xl text-slate-700 font-semibold">ફોનનો કૅમેરા ખોલીને આ કોડ પર રાખો</p>
        <p className="mt-8 inline-flex items-center gap-3 rounded-2xl bg-[#25D366] text-white text-3xl font-extrabold px-8 py-4">
          <MessageCircle className="w-9 h-9" /> WhatsApp
        </p>
        <p className="mt-4 text-lg text-slate-500 break-all">{url}</p>
        <div className="mt-6 flex items-center justify-center gap-2 text-base text-slate-500">{t("common.poweredBy")} <Logo size="sm" /></div>
      </div>
    </div>
  );
}
