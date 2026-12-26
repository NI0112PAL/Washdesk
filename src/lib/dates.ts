/** Calendar days as "YYYY-MM-DD" text, always in Indian time (the server itself may run in UTC). */
const IST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

/** How many days ahead the shop is told about a birthday. */
export const BIRTHDAY_WINDOW_DAYS = 7;
/** Furthest delivery date a customer can ask for. */
export const MAX_DELIVERY_DAYS = 60;

export function todayIST(now: Date = new Date()): string {
  return IST.format(now);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** True for a date that really exists ("2026-02-30" does not). */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Date of birth from a form, or null when empty or impossible. */
export function cleanDob(v: unknown, today = todayIST()): string | null {
  return isDay(v) && v >= "1900-01-01" && v < today ? v : null;
}

/** Delivery date a customer asked for, or null when empty, past or too far ahead. */
export function cleanWantedDate(v: unknown, today = todayIST()): string | null {
  return isDay(v) && v >= today && v <= addDays(today, MAX_DELIVERY_DAYS) ? v : null;
}

/** "MM-DD" -> days from today, for the coming week. 29 February is kept on the 28th in other years. */
export function upcomingBirthdays(today = todayIST(), days = BIRTHDAY_WINDOW_DAYS): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i <= days; i++) {
    const day = addDays(today, i);
    const md = day.slice(5);
    out.set(md, i);
    if (md === "02-28" && !isDay(`${day.slice(0, 4)}-02-29`)) out.set("02-29", i);
  }
  return out;
}

/** Days until the next birthday when it falls in the coming week, else null. */
export function birthdayIn(dob: string | null | undefined, today = todayIST()): number | null {
  return dob ? upcomingBirthdays(today).get(dob.slice(5)) ?? null : null;
}
