"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  translations,
  ITEM_NAME_TRANSLATIONS,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n/translations";

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey) => string;
  tItem: (itemName: string) => string;
  tStatus: (status: string) => string;
  tServiceType: (serviceType: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  locale: "en",
  setLocale: () => {},
  t: (key) => translations.en[key],
  tItem: (name) => name,
  tStatus: (s) => s,
  tServiceType: (s) => s,
});

export const useLanguage = () => useContext(LanguageContext);

const LANG_KEY = "washdesk_lang";

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem(LANG_KEY) as Locale | null;
    if (saved && (saved === "en" || saved === "hi" || saved === "gu")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(saved);
    }
  }, []);

  function setLocale(next: Locale) {
    setLocaleState(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(LANG_KEY, next);
      document.cookie = `${LANG_KEY}=${next}; path=/; max-age=31536000`;
    }
  }

  function t(key: TranslationKey): string {
    return translations[locale][key] || translations.en[key] || key;
  }

  function tItem(itemName: string): string {
    if (locale === "en") return itemName;
    const mapped = ITEM_NAME_TRANSLATIONS[itemName.toLowerCase()];
    return mapped ? mapped[locale] : itemName;
  }

  function tStatus(status: string): string {
    const key = `status.${status}` as TranslationKey;
    if (key in translations[locale]) {
      return translations[locale][key];
    }
    const payKey = `payment.${status}` as TranslationKey;
    if (payKey in translations[locale]) {
      return translations[locale][payKey];
    }
    const subKey = `sub.${status}` as TranslationKey;
    if (subKey in translations[locale]) {
      return translations[locale][subKey];
    }
    return status;
  }

  function tServiceType(serviceType: string): string {
    const key = `serviceType.${serviceType}` as TranslationKey;
    return key in translations[locale] ? translations[locale][key] : serviceType;
  }

  return (
    <LanguageContext.Provider
      value={{ locale, setLocale, t, tItem, tStatus, tServiceType }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
