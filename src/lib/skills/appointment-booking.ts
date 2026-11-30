import { z } from "zod";

import { BUSINESS_TIMEZONE } from "@/lib/business-timezone";
import { registerSkill } from "@/lib/skills/registry";
import type { SkillDefinition } from "@/lib/skills/types";

export const appointmentBookingSettingsSchema = z.object({
  calendarId: z.string().default("").meta({ ui: "calendar" }),
  searchHorizonDays: z.number().int().min(1).max(60).default(14),
});

export type AppointmentBookingSettings = z.infer<typeof appointmentBookingSettingsSchema>;

const defaultSettings = appointmentBookingSettingsSchema.parse({});

function resolveSettings(settings: Record<string, unknown>): AppointmentBookingSettings {
  return appointmentBookingSettingsSchema.parse(settings);
}

const def: SkillDefinition = {
  id: "appointment_booking",
  name: "Appointment booking",
  settingsSchema: appointmentBookingSettingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  buildToolContext: async (toolName, settings, turn) => {
    const resolved = resolveSettings(settings);
    const base = {
      locationId: turn.locationId,
      contactId: turn.contactId,
      calendarId: resolved.calendarId,
      timezone: BUSINESS_TIMEZONE,
    };

    if (toolName === "check_calendar_availability") {
      return {
        ...base,
        searchHorizonDays: resolved.searchHorizonDays,
      };
    }
    if (toolName === "book_appointment") {
      return base;
    }
    return {};
  },
};

export function registerAppointmentBookingSkill(): void {
  registerSkill(def);
}