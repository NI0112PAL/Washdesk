import type { Locale } from "@/lib/i18n/translations";

/** Checks for calendar days ("YYYY-MM-DD"): the date of birth and the delivery day a customer asks for. Display helpers are in order-dates.ts. */

/** True for a real calendar day written as YYYY-MM-DD (2026-02-30 is not one). */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Today in India, where the shops are, whatever the clock of the server or phone says. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** A believable date of birth: a real day, from 1900 up to today. */
export function isDob(v: unknown): v is string {
  return isDay(v) && v >= "1900-01-01" && v <= todayInIndia();
}

/** "14 March" in the reader's language. The year (the customer's age) is left out on purpose. */
export function formatBirthday(dob: string, locale: Locale): string {
  return new Intl.DateTimeFormat(`${locale}-IN`, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${dob}T00:00:00Z`));
}
