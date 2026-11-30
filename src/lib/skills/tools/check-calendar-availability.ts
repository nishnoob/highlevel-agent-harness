import { z } from "zod";

import { getCalendarFreeSlots } from "@/lib/crm/calendars";
import { registerTool } from "@/lib/skills/tool-registry";
import type { ToolDefinition } from "@/lib/skills/types";
import {
  buildCalendarToolContext,
  calendarSettingsDefaults,
  calendarSettingsSchema,
  CALENDAR_SETTINGS_KEY,
} from "@/lib/skills/tools/calendar-tool-settings";
import {
  filterSlotsByPartOfDay,
  formatSlotsForCustomer,
  mergeSlotsByDate,
  type PartOfDay,
} from "@/lib/skills/tools/slot-shape";
import {
  addCalendarDays,
  compareDateKeys,
  daysBetweenInclusive,
  endOfLocalDay,
  formatDateInTimezone,
  startOfLocalDay,
} from "@/lib/skills/tools/timezone-utils";

const MAX_RANGE_DAYS = 14;

const inputSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  partOfDay: z.enum(["morning", "afternoon", "evening", "any"]).optional(),
});

const contextSchema = z.object({
  locationId: z.string(),
  calendarId: z.string(),
  timezone: z.string(),
  searchHorizonDays: z.number().int(),
});

async function fetchSlotsForRange(
  locationId: string,
  calendarId: string,
  timezone: string,
  startDate: string,
  endDate: string,
): Promise<Record<string, string[]> | { error: string }> {
  const rangeStart = startOfLocalDay(startDate, timezone);
  const rangeEnd = endOfLocalDay(endDate, timezone);
  if (!rangeStart || !rangeEnd) {
    return { error: "invalid date range" };
  }
  const result = await getCalendarFreeSlots(locationId, calendarId, {
    startDate: rangeStart,
    endDate: rangeEnd,
    timezone,
  });
  if ("error" in result) return { error: result.error };
  return result.slotsByDate;
}

async function execute(
  input: z.infer<typeof inputSchema>,
  ctx: { context: unknown },
): Promise<unknown> {
  const context = contextSchema.safeParse(ctx.context);
  if (!context.success) {
    return { status: "error", message: "invalid tool context" };
  }
  const { locationId, calendarId, timezone, searchHorizonDays } = context.data;
  if (!calendarId) {
    return { status: "error", message: "No calendar is configured" };
  }

  const partOfDay: PartOfDay = input.partOfDay ?? "any";
  const fetchedAt = new Date().toISOString();
  const todayLocal = formatDateInTimezone(new Date(), timezone);

  if (compareDateKeys(input.startDate, todayLocal) < 0) {
    return { status: "error", message: "startDate cannot be in the past" };
  }
  if (compareDateKeys(input.endDate, input.startDate) < 0) {
    return { status: "error", message: "endDate must be on or after startDate" };
  }

  let spanDays = daysBetweenInclusive(input.startDate, input.endDate);
  if (spanDays > MAX_RANGE_DAYS) {
    return { status: "error", message: `date range cannot exceed ${MAX_RANGE_DAYS} days per call` };
  }

  const horizonEnd =
    addCalendarDays(input.startDate, searchHorizonDays - 1, timezone) ?? input.endDate;
  const effectiveEnd =
    compareDateKeys(input.endDate, horizonEnd) <= 0 ? input.endDate : horizonEnd;

  const raw = await fetchSlotsForRange(
    locationId,
    calendarId,
    timezone,
    input.startDate,
    effectiveEnd,
  );
  if ("error" in raw) {
    return { status: "error", message: raw.error };
  }

  const filtered = filterSlotsByPartOfDay(raw, partOfDay, timezone);
  const hasSlots = Object.values(filtered).some((t) => t.length > 0);

  if (hasSlots) {
    return {
      status: "available",
      days: formatSlotsForCustomer(filtered, timezone, { maxDays: 5, maxTimesPerDay: 8 }),
      fetchedAt,
    };
  }

  let merged: Record<string, string[]> = {};
  let cursor = addCalendarDays(effectiveEnd, 1, timezone);
  const lastAllowed = horizonEnd;
  if (!cursor) {
    return { status: "no_availability" };
  }

  while (cursor && compareDateKeys(cursor, lastAllowed) <= 0) {
    const chunkEnd = addCalendarDays(cursor, MAX_RANGE_DAYS - 1, timezone);
    if (!chunkEnd) break;
    const chunkEndClamped =
      compareDateKeys(chunkEnd, lastAllowed) <= 0 ? chunkEnd : lastAllowed;

    const chunk = await fetchSlotsForRange(
      locationId,
      calendarId,
      timezone,
      cursor,
      chunkEndClamped,
    );
    if ("error" in chunk) {
      return { status: "error", message: chunk.error };
    }
    merged = mergeSlotsByDate(merged, filterSlotsByPartOfDay(chunk, partOfDay, timezone));

    const nextStart = addCalendarDays(chunkEndClamped, 1, timezone);
    if (!nextStart || compareDateKeys(nextStart, lastAllowed) > 0) break;
    cursor = nextStart;
  }

  const nearest = formatSlotsForCustomer(merged, timezone, { maxDays: 3, maxTimesPerDay: 4 });
  if (nearest.length > 0) {
    return {
      status: "no_availability_in_range",
      widened: true,
      days: nearest,
      fetchedAt,
    };
  }

  return { status: "no_availability", fetchedAt };
}

const def: ToolDefinition = {
  name: "check_calendar_availability",
  description:
    "Look up open appointment times on the business calendar for a local date range (YYYY-MM-DD in the business timezone). " +
    "Optional partOfDay filters to morning (before noon), afternoon (noon–5pm), or evening (5pm+). " +
    "Never compute UTC offsets yourself—use the current date/time context and pass concrete local dates. " +
    "Returns days with IST time labels and exact startTime values to pass to book_appointment (do not show startTime to the customer).",
  inputSchema,
  contextSchema,
  settingsKey: CALENDAR_SETTINGS_KEY,
  settingsSchema: calendarSettingsSchema,
  defaultSettings: calendarSettingsDefaults,
  buildContext: buildCalendarToolContext,
  execute: async (input, ctx) => execute(inputSchema.parse(input), ctx),
};

export function registerCheckCalendarAvailabilityTool(): void {
  registerTool(def);
}