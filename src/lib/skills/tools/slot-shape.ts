import {
  formatDateInTimezone,
  localHourInTimezone,
  startOfLocalDay,
} from "@/lib/skills/tools/timezone-utils";

export type PartOfDay = "morning" | "afternoon" | "evening" | "any";

export type CompactDaySlots = { date: string; times: string[] };

export type CustomerSlotOption = { time: string; startTime: string };

export type CustomerDaySlots = {
  date: string;
  dayLabel: string;
  options: CustomerSlotOption[];
};

function formatDayLabel(dateKey: string, timeZone: string): string {
  const anchor = startOfLocalDay(dateKey, timeZone);
  if (!anchor) return dateKey;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(anchor);
}

function formatTimeLabel(iso: string, timeZone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatSlotsForCustomer(
  slotsByDate: Record<string, string[]>,
  timeZone: string,
  opts: { maxDays: number; maxTimesPerDay: number },
): CustomerDaySlots[] {
  return toCompactSlots(slotsByDate, opts).map(({ date, times }) => ({
    date,
    dayLabel: formatDayLabel(date, timeZone),
    options: times.map((startTime) => ({
      time: formatTimeLabel(startTime, timeZone),
      startTime,
    })),
  }));
}

export function formatBookedSlot(
  startTime: string,
  timeZone: string,
): { date: string; dayLabel: string; time: string } {
  const d = new Date(startTime);
  const date = formatDateInTimezone(d, timeZone);
  return {
    date,
    dayLabel: formatDayLabel(date, timeZone),
    time: formatTimeLabel(startTime, timeZone),
  };
}

export function filterSlotsByPartOfDay(
  slotsByDate: Record<string, string[]>,
  partOfDay: PartOfDay,
  timeZone: string,
): Record<string, string[]> {
  if (partOfDay === "any") return { ...slotsByDate };

  const out: Record<string, string[]> = {};
  for (const [date, times] of Object.entries(slotsByDate)) {
    const filtered = times.filter((iso) => {
      const hour = localHourInTimezone(iso, timeZone);
      if (hour < 0) return false;
      if (partOfDay === "morning") return hour < 12;
      if (partOfDay === "afternoon") return hour >= 12 && hour < 17;
      return hour >= 17;
    });
    if (filtered.length > 0) out[date] = filtered;
  }
  return out;
}

export function sampleTimesEvenly(times: string[], max: number): string[] {
  if (times.length <= max) return [...times].sort();
  const sorted = [...times].sort();
  if (max <= 1) return [sorted[0]!];
  const result: string[] = [];
  for (let i = 0; i < max; i++) {
    const idx = Math.round((i * (sorted.length - 1)) / (max - 1));
    result.push(sorted[idx]!);
  }
  return [...new Set(result)];
}

export function toCompactSlots(
  slotsByDate: Record<string, string[]>,
  opts: { maxDays: number; maxTimesPerDay: number },
): CompactDaySlots[] {
  const dates = Object.keys(slotsByDate).sort();
  const out: CompactDaySlots[] = [];
  for (const date of dates.slice(0, opts.maxDays)) {
    const times = sampleTimesEvenly(slotsByDate[date] ?? [], opts.maxTimesPerDay);
    if (times.length > 0) out.push({ date, times });
  }
  return out;
}

export function mergeSlotsByDate(
  a: Record<string, string[]>,
  b: Record<string, string[]>,
): Record<string, string[]> {
  const out: Record<string, string[]> = { ...a };
  for (const [date, times] of Object.entries(b)) {
    const existing = out[date] ?? [];
    const merged = [...new Set([...existing, ...times])].sort();
    out[date] = merged;
  }
  return out;
}