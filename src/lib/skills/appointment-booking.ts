import { z } from "zod";

import { registerSkill } from "@/lib/skills/registry";
import { resolveSkillTimezone } from "@/lib/skills/location-timezone-cache";
import type { SkillDefinition, TurnContext } from "@/lib/skills/types";

export const appointmentBookingSettingsSchema = z.object({
  calendarId: z.string().default("").meta({ ui: "calendar" }),
  timezone: z.string().default(""),
  searchHorizonDays: z.number().int().min(1).max(60).default(14),
  confirmBeforeBooking: z.boolean().default(true),
});

export type AppointmentBookingSettings = z.infer<typeof appointmentBookingSettingsSchema>;

const defaultSettings = appointmentBookingSettingsSchema.parse({});

async function resolveSettings(
  settings: Record<string, unknown>,
  turn: TurnContext,
): Promise<AppointmentBookingSettings & { effectiveTimezone: string }> {
  const parsed = appointmentBookingSettingsSchema.parse(settings);
  const effectiveTimezone = await resolveSkillTimezone(parsed.timezone, turn.locationId);
  return { ...parsed, effectiveTimezone };
}

const def: SkillDefinition = {
  id: "appointment_booking",
  name: "Appointment booking",
  description:
    "Check calendar availability and book appointments for the contact using the configured HighLevel calendar.",
  tools: ["check_calendar_availability", "book_appointment"],
  settingsSchema: appointmentBookingSettingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  resolveTimezone: async (settings, turn) => {
    const { effectiveTimezone } = await resolveSettings(settings, turn);
    return effectiveTimezone;
  },
  instructions: async (settings, turn) => {
    const resolved = await resolveSettings(settings, turn);
    const noCalendar = !resolved.calendarId.trim();

    const bookingFlow = resolved.confirmBeforeBooking
      ? "Before booking, confirm the exact slot in friendly local time and wait for a clear yes from the customer, then call book_appointment with the matching ISO time from availability."
      : "When the customer picks a specific slot, call book_appointment with the matching ISO time from availability (no extra confirmation step).";

    const unavailable =
      noCalendar
        ? "No calendar is configured: tell the customer booking is temporarily unavailable and offer to have the team follow up. Do not call booking tools."
        : "";

    return [
      "## Appointment booking",
      unavailable,
      'Resolve relative requests (e.g. "tomorrow afternoon", "next Friday") using the Current date and time line in the prompt—never guess UTC.',
      "Call check_calendar_availability with concrete local YYYY-MM-DD dates and an appropriate partOfDay when needed.",
      "Offer at most 2–3 options in friendly local wording; never show raw ISO strings to the customer.",
      bookingFlow,
      "If book_appointment returns needs_info, ask for the missing detail, call update_contact_field if needed, then book_appointment again.",
      "If slot_taken, apologize briefly and offer alternatives from the tool result.",
      "If no_availability_in_range or no_availability, explain honestly and offer nearest days or ask to widen the search.",
      "Never claim a booking succeeded unless book_appointment returns status booked or already_booked.",
      "After a successful booking, state the day, local time, and timezone clearly.",
    ]
      .filter((line) => line.length > 0)
      .join("\n");
  },
  buildToolContext: async (toolName, settings, turn) => {
    const resolved = await resolveSettings(settings, turn);
    const base = {
      locationId: turn.locationId,
      contactId: turn.contactId,
      calendarId: resolved.calendarId,
      timezone: resolved.effectiveTimezone,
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