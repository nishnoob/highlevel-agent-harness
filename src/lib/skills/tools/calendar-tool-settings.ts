import { z } from "zod";

import { BUSINESS_TIMEZONE } from "@/lib/business-timezone";
import type { TurnContext } from "@/lib/skills/types";

export const calendarSettingsSchema = z.object({
  calendarId: z.string().default("").meta({ ui: "calendar" }),
  searchHorizonDays: z.number().int().min(1).max(60).default(14),
});

export const calendarSettingsDefaults = calendarSettingsSchema.parse({}) as Record<string, unknown>;

export const CALENDAR_SETTINGS_KEY = "calendar";

export function buildCalendarToolContext(
  settings: Record<string, unknown>,
  turn: TurnContext,
  toolName: string,
): Record<string, unknown> {
  const parsed = calendarSettingsSchema.parse({ ...calendarSettingsDefaults, ...settings });
  const base = {
    locationId: turn.locationId,
    contactId: turn.contactId,
    calendarId: parsed.calendarId,
    timezone: BUSINESS_TIMEZONE,
  };

  if (toolName === "check_calendar_availability") {
    return {
      ...base,
      searchHorizonDays: parsed.searchHorizonDays,
    };
  }
  if (toolName === "book_appointment") {
    return base;
  }
  return base;
}