import { localHourInTimezone } from "@/lib/skills/tools/timezone-utils";

export type PartOfDay = "morning" | "afternoon" | "evening" | "any";

export type CompactDaySlots = { date: string; times: string[] };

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