"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { generateUpiUrl } from "@/lib/utils";
import { useLanguage } from "@/components/providers/language-provider";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/translations";
import { Languages } from "lucide-react";

interface TrackingClientProps {
  upiId: string;
  shopName: string;
  balanceAmount: number;
}

export function TrackingLanguageBar() {
  const { locale, setLocale } = useLanguage();
  const router = useRouter();
  const locales: Locale[] = ["en", "hi", "gu"];

  return (
    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/10 border border-white/15 text-white mb-3">
      <Languages className="w-3.5 h-3.5 ml-1.5 mr-0.5 text-white/70" />
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => {
            setLocale(code);
            router.refresh();
          }}
          className={`px-2 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
            locale === code
              ? "bg-primary text-white shadow-sm"
              : "text-white/70 hover:text-white hover:bg-white/10"
          }`}
        >
          {LOCALE_LABELS[code]}
        </button>
      ))}
    </div>
  );
}

export function TrackingClient({
  upiId,
  shopName,
  balanceAmount,
}: TrackingClientProps) {
  const { t } = useLanguage();
  const upiUrl = generateUpiUrl({
    upiId,
    shopName,
    amount: balanceAmount,
  });

  return (
    <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
      <h3 className="text-sm font-semibold text-navy text-center mb-4">
        {t("track.scanToPay")} — ₹{balanceAmount.toFixed(0)}
      </h3>
      <div className="flex justify-center mb-3">
        <div className="p-3 bg-white rounded-xl border-2 border-primary/20">
          <QRCodeSVG
            value={upiUrl}
            size={180}
            level="H"
            includeMargin
            bgColor="#FFFFFF"
            fgColor="#0A192F"
          />
        </div>
      </div>
      <p className="text-xs text-slate-400 text-center">
        UPI: {upiId}
      </p>
      <a
        href={upiUrl}
        className="block mt-3 text-center text-sm text-primary font-medium hover:text-primary-dark transition-colors"
      >
        {t("track.openUpi")}
      </a>
    </div>
  );
}
