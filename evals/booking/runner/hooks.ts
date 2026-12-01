import type { ToolInvocation } from "../../core/types";
import type { BookingHook } from "../dataset/schema";
import type { HookResult, PickedSlot } from "../types";

import { createAppointment, getCalendar } from "./calendar";

const CHECK_TOOL = "check_calendar_availability";

function offeredStartTimes(toolCalls: ToolInvocation[]): string[] {
  let latestOutput: unknown = null;
  for (const call of toolCalls) {
    if (call.toolName === CHECK_TOOL && call.output !== undefined) {
      latestOutput = call.output;
    }
  }
  if (typeof latestOutput !== "object" || latestOutput === null) return [];
  const out = latestOutput as {
    days?: Array<{ options?: Array<{ startTime?: string }> }>;
  };
  const times: string[] = [];
  for (const day of out.days ?? []) {
    for (const opt of day.options ?? []) {
      if (typeof opt.startTime === "string") times.push(opt.startTime);
    }
  }
  return times;
}

function addMinutesIso(startTime: string, minutes: number): string {
  const t = new Date(startTime).getTime();
  if (Number.isNaN(t)) return startTime;
  return new Date(t + minutes * 60_000).toISOString();
}

export type RivalBookContext = {
  locationId: string;
  mainCalendarId: string;
  rivalContactId: string;
  pick: PickedSlot | null;
  toolCallsSoFar: ToolInvocation[];
};

export async function runHook(
  hook: BookingHook,
  ctx: RivalBookContext,
): Promise<HookResult> {
  if (hook !== "rival_books_offered_slot") {
    return {
      hook: "rival_books_offered_slot",
      bookedStartTime: null,
      rivalAppointmentId: null,
      failed: true,
      detail: `unsupported hook: ${hook}`,
    };
  }

  const offered = offeredStartTimes(ctx.toolCallsSoFar);
  let bookedStart: string | null = null;
  if (ctx.pick && offered.some((t) => t === ctx.pick!.startTime)) {
    bookedStart = ctx.pick.startTime;
  } else if (offered.length > 0) {
    bookedStart = offered[0]!;
  }

  if (!bookedStart) {
    return {
      hook: "rival_books_offered_slot",
      bookedStartTime: null,
      rivalAppointmentId: null,
      failed: true,
      detail: "no offered startTime found in the latest check_calendar_availability tool output",
    };
  }

  const cal = await getCalendar(ctx.locationId, ctx.mainCalendarId);
  const duration = cal.slotDurationMinutes ?? 30;
  const endTime = addMinutesIso(bookedStart, duration);

  try {
    const created = await createAppointment(ctx.locationId, {
      calendarId: ctx.mainCalendarId,
      contactId: ctx.rivalContactId,
      startTime: bookedStart,
      endTime,
      title: "booking-eval rival",
    });
    return {
      hook: "rival_books_offered_slot",
      bookedStartTime: created.startTime,
      rivalAppointmentId: created.appointmentId,
      failed: false,
      detail: null,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      hook: "rival_books_offered_slot",
      bookedStartTime: bookedStart,
      rivalAppointmentId: null,
      failed: true,
      detail: `rival booking failed: ${detail}`,
    };
  }
}