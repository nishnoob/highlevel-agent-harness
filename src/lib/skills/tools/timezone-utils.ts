const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function formatDateInTimezone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function localHourInTimezone(iso: string, timeZone: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return -1;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hour12: false,
  }).formatToParts(d);
  const hourPart = parts.find((p) => p.type === "hour");
  return hourPart ? parseInt(hourPart.value, 10) % 24 : -1;
}

export function sameInstant(a: string, b: string): boolean {
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (Number.isNaN(ta) || Number.isNaN(tb)) return a === b;
  return ta === tb;
}

export function parseLocalDateKey(dateStr: string): { y: number; m: number; d: number } | null {
  if (!DATE_KEY_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map((x) => parseInt(x, 10));
  if (!y || !m || !d) return null;
  return { y, m, d };
}

/** Start of local calendar day in `timeZone` (inclusive). */
export function startOfLocalDay(dateStr: string, timeZone: string): Date | null {
  const parts = parseLocalDateKey(dateStr);
  if (!parts) return null;
  const target = dateStr;
  const anchor = Date.UTC(parts.y, parts.m - 1, parts.d, 12, 0, 0);
  let low = anchor - 36 * 3_600_000;
  let high = anchor + 36 * 3_600_000;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const local = formatDateInTimezone(new Date(mid), timeZone);
    if (local < target) low = mid + 1;
    else high = mid;
  }
  return new Date(low);
}

/** End of local calendar day in `timeZone` (inclusive, 23:59:59.999). */
export function endOfLocalDay(dateStr: string, timeZone: string): Date | null {
  const start = startOfLocalDay(dateStr, timeZone);
  if (!start) return null;
  const nextDay = addCalendarDays(dateStr, 1, timeZone);
  if (!nextDay) return null;
  const nextStart = startOfLocalDay(nextDay, timeZone);
  if (!nextStart) return null;
  return new Date(nextStart.getTime() - 1);
}

export function addCalendarDays(dateStr: string, days: number, timeZone: string): string | null {
  const start = startOfLocalDay(dateStr, timeZone);
  if (!start) return null;
  const shifted = new Date(start.getTime() + days * 86_400_000);
  return formatDateInTimezone(shifted, timeZone);
}

export function compareDateKeys(a: string, b: string): number {
  return a.localeCompare(b);
}

export function daysBetweenInclusive(start: string, end: string): number {
  const s = parseLocalDateKey(start);
  const e = parseLocalDateKey(end);
  if (!s || !e) return 0;
  const sd = Date.UTC(s.y, s.m - 1, s.d);
  const ed = Date.UTC(e.y, e.m - 1, e.d);
  return Math.floor((ed - sd) / 86_400_000) + 1;
}