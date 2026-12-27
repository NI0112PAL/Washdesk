import type { Locale } from "@/lib/i18n/translations";

/** Calendar days on the customer order page: plain "YYYY-MM-DD" strings, always counted in India time. */
const ZONE = "Asia/Kolkata";
const TAGS: Record<Locale, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

const noon = (day: string) => new Date(`${day}T12:00:00Z`);

export function addDays(day: string, n: number): string {
  const d = noon(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * First day the clothes can be back: two days on, the same 48 hours a new order starts with at the counter.
 * Fast pick & drop is the same day, or the next day once the morning is over.
 */
export function earliestDay(fast: boolean, now = new Date()): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(now);
  if (!fast) return addDays(today, 2);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" }).format(now));
  return hour < 12 ? today : addDays(today, 1);
}

/** "Tue, 29 Dec" in the customer's language. */
export function formatDay(day: string, locale: Locale = "en", withYear = false): string {
  return new Intl.DateTimeFormat(TAGS[locale], {
    timeZone: "UTC", weekday: "short", day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}),
  }).format(noon(day));
}

export function monthNames(locale: Locale): string[] {
  const f = new Intl.DateTimeFormat(TAGS[locale], { timeZone: "UTC", month: "long" });
  return Array.from({ length: 12 }, (_, m) => f.format(new Date(Date.UTC(2024, m, 15))));
}

/** Day, month and year picked in three lists -> "YYYY-MM-DD"; "" when nothing is picked; null when it is not a real past date. */
export function birthDate(d: string, m: string, y: string): string | null {
  if (!d && !m && !y) return "";
  if (!d || !m || !y) return null;
  const day = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const at = noon(day);
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== day || at.getTime() > Date.now()) return null;
  return day;
}
