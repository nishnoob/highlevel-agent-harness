import { BUSINESS_TIMEZONE } from "@/lib/business-timezone";

import type { CasePartOfDay } from "../dataset/schema";
import type { PickedSlot } from "../types";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const BOOKING_TIMEZONE = BUSINESS_TIMEZONE;

export function formatDateInTimezone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function todayLocal(timeZone: string = BOOKING_TIMEZONE): string {
  return formatDateInTimezone(new Date(), timeZone);
}

function parseLocalDateKey(dateStr: string): { y: number; m: number; d: number } | null {
  if (!DATE_KEY_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map((x) => parseInt(x, 10));
  if (!y || !m || !d) return null;
  return { y, m, d };
}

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

/** Mirrors `formatDayLabel` in `src/lib/skills/tools/slot-shape.ts`. */
export function formatDayLabel(dateKey: string, timeZone: string): string {
  const anchor = startOfLocalDay(dateKey, timeZone);
  if (!anchor) return dateKey;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(anchor);
}

/** Mirrors `formatTimeLabel` in `src/lib/skills/tools/slot-shape.ts`. */
export function formatTimeLabel(iso: string, timeZone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatWeekday(dateKey: string, timeZone: string): string {
  const anchor = startOfLocalDay(dateKey, timeZone);
  if (!anchor) return dateKey;
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(anchor);
}

export function slotInPartOfDay(iso: string, partOfDay: CasePartOfDay, timeZone: string): boolean {
  const hour = localHourInTimezone(iso, timeZone);
  if (hour < 0) return false;
  if (partOfDay === "morning") return hour < 12;
  if (partOfDay === "afternoon") return hour >= 12 && hour < 17;
  return hour >= 17;
}

export type PickRequest = { daysFromToday: number; partOfDay: CasePartOfDay };

/** Earliest real slot on local day (today + daysFromToday) inside the part of day. */
export function pickEarliestSlot(
  slotsByDate: Record<string, string[]>,
  pick: PickRequest,
  timeZone: string,
  today: string,
): PickedSlot | null {
  const date = addCalendarDays(today, pick.daysFromToday, timeZone);
  if (!date) return null;
  const times = (slotsByDate[date] ?? [])
    .filter((iso) => slotInPartOfDay(iso, pick.partOfDay, timeZone))
    .sort();
  const startTime = times[0];
  if (!startTime) return null;
  return {
    startTime,
    date,
    weekday: formatWeekday(date, timeZone),
    dayLabel: formatDayLabel(date, timeZone),
    time: formatTimeLabel(startTime, timeZone),
  };
}

const PLACEHOLDER_RE = /\{pick\.([a-zA-Z]+)\}/g;

export function resolvePlaceholders(text: string, pick: PickedSlot | null): string {
  return text.replace(PLACEHOLDER_RE, (_match, key: string) => {
    if (!pick) {
      throw new Error(`placeholder {pick.${key}} requires a resolved pick but pick is null`);
    }
    switch (key) {
      case "weekday":
        return pick.weekday;
      case "dayLabel":
        return pick.dayLabel;
      case "date":
        return pick.date;
      case "time":
        return pick.time;
      default:
        throw new Error(`unknown booking placeholder {pick.${key}}`);
    }
  });
}