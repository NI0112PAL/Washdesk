"use client";

import React from "react";
import { useLanguage } from "@/components/providers/language-provider";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/translations";
import { Languages } from "lucide-react";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  dark = false,
  compact = false,
  className,
}: {
  dark?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const { locale, setLocale } = useLanguage();
  const locales: Locale[] = ["en", "hi", "gu"];

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 p-1 rounded-xl border",
        dark
          ? "bg-white/10 border-white/15 text-white"
          : "bg-slate-100 border-slate-200 text-slate-700",
        className
      )}
    >
      {!compact && (
        <Languages
          className={cn(
            "w-3.5 h-3.5 ml-1.5 mr-0.5 shrink-0",
            dark ? "text-white/70" : "text-slate-500"
          )}
        />
      )}
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLocale(code)}
          className={cn(
            "px-2 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
            locale === code
              ? dark
                ? "bg-primary text-white shadow-sm"
                : "bg-white text-navy shadow-sm"
              : dark
              ? "text-white/70 hover:text-white hover:bg-white/10"
              : "text-slate-500 hover:text-navy"
          )}
        >
          {LOCALE_LABELS[code]}
        </button>
      ))}
    </div>
  );
}
