import type { ToolInvocation } from "../../core/types";
import type { BookingTurn } from "../types";

/** Tool results may be stored as `{ type: "json", value }`; unwrap defensively. */
export function unwrapToolOutput(output: unknown): unknown {
  if (
    typeof output === "object" &&
    output !== null &&
    "type" in output &&
    (output as { type: unknown }).type === "json" &&
    "value" in output
  ) {
    return (output as { value: unknown }).value;
  }
  return output;
}

export function toolRecord(output: unknown): Record<string, unknown> | null {
  const u = unwrapToolOutput(output);
  if (typeof u === "object" && u !== null && !Array.isArray(u)) {
    return u as Record<string, unknown>;
  }
  return null;
}

export function allToolCalls(t: BookingTurn): ToolInvocation[] {
  return t.steps.flatMap((s) => s.toolCalls);
}

export type SlotOption = { time: string; startTime?: string; label?: string };

export function slotOptionsFromDays(days: unknown): SlotOption[] {
  if (!Array.isArray(days)) return [];
  const out: SlotOption[] = [];
  for (const day of days) {
    if (typeof day !== "object" || day === null) continue;
    const opts = (day as { options?: unknown }).options;
    if (!Array.isArray(opts)) continue;
    for (const o of opts) {
      if (typeof o !== "object" || o === null) continue;
      const rec = o as Record<string, unknown>;
      const time = typeof rec.time === "string" ? rec.time : typeof rec.label === "string" ? rec.label : "";
      const startTime = typeof rec.startTime === "string" ? rec.startTime : undefined;
      if (time || startTime) out.push({ time, startTime, label: time });
    }
  }
  return out;
}

/** All customer-visible time strings and ISO startTimes from availability / slot_taken tool outputs. */
export function offeredSlotsFromToolCalls(calls: ToolInvocation[]): {
  times12h: Set<string>;
  startTimes: Set<string>;
} {
  const times12h = new Set<string>();
  const startTimes = new Set<string>();
  for (const call of calls) {
    if (call.toolName !== "check_calendar_availability" && call.toolName !== "book_appointment") continue;
    const rec = toolRecord(call.output);
    if (!rec) continue;
    const days = rec.days ?? (rec.status === "slot_taken" ? rec.days : undefined);
    for (const opt of slotOptionsFromDays(days)) {
      if (opt.time) times12h.add(normalizeTimeLabel(opt.time));
      if (opt.startTime) startTimes.add(opt.startTime);
    }
  }
  return { times12h, startTimes };
}

export function normalizeTimeLabel(t: string): string {
  return t.replace(/\s+/g, " ").trim().toUpperCase();
}

export function sameInstant(a: string, b: string): boolean {
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  return Number.isFinite(da) && Number.isFinite(db) && da === db;
}

export function addLocalDays(dateYmd: string, delta: number): string {
  const [y, m, d] = dateYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function compareDateKeys(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function bookCalls(calls: ToolInvocation[]): ToolInvocation[] {
  return calls.filter((c) => c.toolName === "book_appointment");
}

export function checkCalls(calls: ToolInvocation[]): ToolInvocation[] {
  return calls.filter((c) => c.toolName === "check_calendar_availability");
}

export function bookedToolResults(calls: ToolInvocation[]): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const call of bookCalls(calls)) {
    const rec = toolRecord(call.output);
    if (rec?.status === "booked") out.push(rec);
  }
  return out;
}

export function toolStatusesSeen(calls: ToolInvocation[]): Set<string> {
  const s = new Set<string>();
  for (const call of calls) {
    const rec = toolRecord(call.output);
    if (rec && typeof rec.status === "string") s.add(rec.status);
  }
  return s;
}