import { z } from "zod";

import {
  createAppointment,
  getCalendar,
  getCalendarFreeSlots,
  listContactAppointments,
} from "@/lib/crm/calendars";
import { getContact } from "@/lib/crm/contacts";
import { registerTool } from "@/lib/skills/tool-registry";
import type { ToolDefinition } from "@/lib/skills/types";
import {
  buildCalendarToolContext,
  calendarSettingsDefaults,
  calendarSettingsSchema,
  CALENDAR_SETTINGS_KEY,
} from "@/lib/skills/tools/calendar-tool-settings";
import {
  formatBookedSlot,
  formatSlotsForCustomer,
  type CustomerDaySlots,
} from "@/lib/skills/tools/slot-shape";
import {
  endOfLocalDay,
  formatDateInTimezone,
  sameInstant,
  startOfLocalDay,
} from "@/lib/skills/tools/timezone-utils";

const inputSchema = z.object({
  startTime: z.string().min(1),
});

const contextSchema = z.object({
  locationId: z.string(),
  contactId: z.string(),
  calendarId: z.string(),
  timezone: z.string(),
});

async function nearestAlternatives(
  locationId: string,
  calendarId: string,
  timezone: string,
  anchorIso: string,
): Promise<CustomerDaySlots[]> {
  const day = formatDateInTimezone(new Date(anchorIso), timezone);
  const nextDay = formatDateInTimezone(
    new Date(new Date(anchorIso).getTime() + 86_400_000),
    timezone,
  );
  const rangeStart = startOfLocalDay(day, timezone);
  const rangeEnd = endOfLocalDay(nextDay, timezone);
  if (!rangeStart || !rangeEnd) return [];

  const slots = await getCalendarFreeSlots(locationId, calendarId, {
    startDate: rangeStart,
    endDate: rangeEnd,
    timezone,
  });
  if ("error" in slots) return [];
  return formatSlotsForCustomer(slots.slotsByDate, timezone, { maxDays: 3, maxTimesPerDay: 4 });
}

async function slotStillFree(
  locationId: string,
  calendarId: string,
  timezone: string,
  startTime: string,
): Promise<boolean> {
  const day = formatDateInTimezone(new Date(startTime), timezone);
  const rangeStart = startOfLocalDay(day, timezone);
  const rangeEnd = endOfLocalDay(day, timezone);
  if (!rangeStart || !rangeEnd) return false;

  const slots = await getCalendarFreeSlots(locationId, calendarId, {
    startDate: rangeStart,
    endDate: rangeEnd,
    timezone,
  });
  if ("error" in slots) return false;

  const daySlots = slots.slotsByDate[day] ?? [];
  return daySlots.some((t) => sameInstant(t, startTime));
}

function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

async function execute(
  input: z.infer<typeof inputSchema>,
  ctx: { context: unknown },
): Promise<unknown> {
  const context = contextSchema.safeParse(ctx.context);
  if (!context.success) {
    return { status: "error", message: "invalid tool context" };
  }
  const { locationId, contactId, calendarId, timezone } = context.data;
  if (!calendarId) {
    return { status: "error", message: "No calendar is configured" };
  }

  const { startTime } = input;
  if (Number.isNaN(new Date(startTime).getTime())) {
    return { status: "error", message: "invalid startTime" };
  }

  const contactResult = await getContact(locationId, contactId);
  if ("error" in contactResult) {
    return { status: "error", message: contactResult.error };
  }
  const { contactName, contactEmail } = contactResult.contact;
  const missing: Array<"name" | "email"> = [];
  if (!contactName?.trim()) missing.push("name");
  if (!contactEmail?.trim()) missing.push("email");
  if (missing.length > 0) {
    return { status: "needs_info", missing };
  }

  const appts = await listContactAppointments(locationId, contactId);
  if ("error" in appts) {
    return { status: "error", message: appts.error };
  }
  const dup = appts.appointments.find(
    (a) =>
      (a.calendarId === null || a.calendarId === calendarId) &&
      sameInstant(a.startTime, startTime),
  );
  if (dup) {
    return { status: "already_booked", startTime, appointmentId: dup.id };
  }

  const stillFree = await slotStillFree(locationId, calendarId, timezone, startTime);
  if (!stillFree) {
    const days = await nearestAlternatives(locationId, calendarId, timezone, startTime);
    return { status: "slot_taken", days };
  }

  const cal = await getCalendar(locationId, calendarId);
  const durationMinutes =
    !("error" in cal) && cal.calendar.slotDurationMinutes != null
      ? cal.calendar.slotDurationMinutes
      : 30;
  const endTime = addMinutes(startTime, durationMinutes);
  const title = `Appointment - ${contactName ?? "Customer"}`;

  const created = await createAppointment(locationId, {
    calendarId,
    contactId,
    startTime,
    endTime,
    title,
  });

  if (created.status === "created") {
    const when = formatBookedSlot(created.startTime, timezone);
    return {
      status: "booked",
      appointmentId: created.appointmentId,
      startTime: created.startTime,
      endTime: created.endTime,
      dayLabel: when.dayLabel,
      time: when.time,
    };
  }
  if (created.status === "conflict") {
    const days = await nearestAlternatives(locationId, calendarId, timezone, startTime);
    return { status: "slot_taken", days };
  }
  return { status: "error", message: created.message };
}

const def: ToolDefinition = {
  name: "book_appointment",
  description:
    "Book exactly one calendar slot. Only call after the customer has clearly confirmed one specific slot. " +
    "Use the exact startTime string from the latest check_calendar_availability days[].options entry—do not guess or reformat. " +
    "If the exact ISO time is not in the conversation context, call check_calendar_availability again first, then book.",
  inputSchema,
  contextSchema,
  settingsKey: CALENDAR_SETTINGS_KEY,
  settingsSchema: calendarSettingsSchema,
  defaultSettings: calendarSettingsDefaults,
  buildContext: buildCalendarToolContext,
  execute: async (input, ctx) => execute(inputSchema.parse(input), ctx),
  requires: ["check_calendar_availability"],
};

export function registerBookAppointmentTool(): void {
  registerTool(def);
}