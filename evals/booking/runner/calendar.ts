import type { AppointmentRecord } from "../types";

import {
  HIGHLEVEL_API_BASE,
  HighLevelHttpError,
  highLevelJson,
  resolveToken,
  snippet,
} from "../../retrieval/runner/http";

const CALENDAR_API_VERSION = "2021-04-15";
const LOCATION_API_VERSION = "2021-07-28";
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function timeValue(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (typeof o.date === "string") return o.date;
  }
  return null;
}

function normalizeFreeSlots(body: Record<string, unknown>): Record<string, string[]> {
  const slotsByDate: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(body)) {
    if (!DATE_KEY_RE.test(key)) continue;
    const day = asRecord(value);
    const rawSlots = day.slots ?? (Array.isArray(value) ? value : []);
    if (!Array.isArray(rawSlots)) continue;
    const slots = rawSlots.filter((s): s is string => typeof s === "string");
    if (slots.length > 0) slotsByDate[key] = slots;
  }
  return slotsByDate;
}

function slotDurationMinutes(calendar: Record<string, unknown>): number | null {
  const duration = typeof calendar.slotDuration === "number" ? calendar.slotDuration : null;
  if (duration === null) return null;
  return calendar.slotDurationUnit === "hours" ? duration * 60 : duration;
}

export type CalendarInfo = {
  id: string;
  name: string;
  slotDurationMinutes: number | null;
  timezone: string | null;
};

/** `GET /calendars/{calendarId}/free-slots` — same query shape as `src/lib/crm/calendars.ts`. */
export async function getFreeSlots(
  locationId: string,
  calendarId: string,
  startDate: Date,
  endDate: Date,
  timezone: string,
): Promise<Record<string, string[]>> {
  const step = "calendars.free_slots";
  const token = await resolveToken(locationId, step);
  const url = new URL(`${HIGHLEVEL_API_BASE}/calendars/${calendarId}/free-slots`);
  url.searchParams.set("startDate", String(startDate.getTime()));
  url.searchParams.set("endDate", String(endDate.getTime()));
  url.searchParams.set("timezone", timezone);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Version: CALENDAR_API_VERSION,
        Accept: "application/json",
      },
    });
  } catch (err) {
    throw new HighLevelHttpError({
      step,
      status: 0,
      bodySnippet: snippet(err instanceof Error ? err.message : String(err)),
    });
  }
  const text = await res.text();
  if (!res.ok) {
    throw new HighLevelHttpError({ step, status: res.status, bodySnippet: snippet(text) });
  }
  let parsed: Record<string, unknown> = {};
  try {
    const p: unknown = JSON.parse(text);
    if (typeof p === "object" && p !== null) parsed = p as Record<string, unknown>;
  } catch {
    throw new HighLevelHttpError({ step, status: res.status, bodySnippet: snippet(text) });
  }
  return normalizeFreeSlots(parsed);
}

export async function getCalendar(locationId: string, calendarId: string): Promise<CalendarInfo> {
  const step = "calendars.get";
  const token = await resolveToken(locationId, step);
  const { json } = await highLevelJson({
    step,
    method: "GET",
    path: `/calendars/${calendarId}`,
    version: CALENDAR_API_VERSION,
    token,
  });
  const c = asRecord(json.calendar ?? json);
  const id = asString(c.id) ?? calendarId;
  const name = asString(c.name) ?? asString(c.calendarName) ?? id;
  const timezone =
    asString(c.timezone) ?? asString(c.selectedTimezone) ?? asString(c.availabilityTimezone) ?? null;
  return {
    id,
    name,
    slotDurationMinutes: slotDurationMinutes(c),
    timezone,
  };
}

function toAppointmentRecord(item: unknown): AppointmentRecord | null {
  const a = asRecord(item);
  const id = asString(a.id);
  const startTime = timeValue(a.startTime);
  if (!id || !startTime) return null;
  return {
    id,
    calendarId: asString(a.calendarId),
    contactId: asString(a.contactId),
    startTime,
    endTime: timeValue(a.endTime),
    title: asString(a.title) ?? asString(a.appointmentTitle) ?? asString(a.name),
  };
}

/** `GET /contacts/{contactId}/appointments` (v2021-07-28). */
export async function listContactAppointments(
  locationId: string,
  contactId: string,
): Promise<AppointmentRecord[]> {
  const step = "contacts.appointments";
  const token = await resolveToken(locationId, step);
  const { json } = await highLevelJson({
    step,
    method: "GET",
    path: `/contacts/${contactId}/appointments`,
    version: LOCATION_API_VERSION,
    token,
  });
  const raw =
    (Array.isArray(json.events) ? json.events : null) ??
    (Array.isArray(json.appointments) ? json.appointments : null) ??
    (Array.isArray(json.data) ? json.data : []);
  return raw.map(toAppointmentRecord).filter((a): a is AppointmentRecord => a !== null);
}

export type CreateAppointmentInput = {
  calendarId: string;
  contactId: string;
  startTime: string;
  endTime: string;
  title?: string;
};

/** `POST /calendars/events/appointments` */
export async function createAppointment(
  locationId: string,
  input: CreateAppointmentInput,
): Promise<{ appointmentId: string; startTime: string; endTime: string }> {
  const step = "calendars.create_appointment";
  const token = await resolveToken(locationId, step);
  const body: Record<string, unknown> = {
    calendarId: input.calendarId,
    locationId,
    contactId: input.contactId,
    startTime: input.startTime,
    endTime: input.endTime,
    appointmentStatus: "confirmed",
    ignoreDateRange: false,
    toNotify: false,
  };
  if (input.title) body.title = input.title;
  const { json } = await highLevelJson({
    step,
    method: "POST",
    path: "/calendars/events/appointments",
    version: CALENDAR_API_VERSION,
    token,
    body,
  });
  const event = asRecord(json.event ?? json.appointment ?? json);
  const appointmentId = asString(event.id);
  if (!appointmentId) {
    throw new HighLevelHttpError({
      step,
      status: 200,
      bodySnippet: "appointment created but response missing id",
    });
  }
  return {
    appointmentId,
    startTime: timeValue(event.startTime) ?? input.startTime,
    endTime: timeValue(event.endTime) ?? input.endTime,
  };
}

/**
 * `DELETE /calendars/events/{eventId}` — not used by the app; convention matches HighLevel v2 calendar events API.
 * Tolerates 404 (already deleted).
 */
export async function deleteAppointment(locationId: string, eventId: string): Promise<void> {
  const step = "calendars.delete_event";
  const token = await resolveToken(locationId, step);
  let res: Response;
  try {
    res = await fetch(`${HIGHLEVEL_API_BASE}/calendars/events/${eventId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        Version: CALENDAR_API_VERSION,
        Accept: "application/json",
      },
    });
  } catch (err) {
    throw new HighLevelHttpError({
      step,
      status: 0,
      bodySnippet: snippet(err instanceof Error ? err.message : String(err)),
    });
  }
  if (res.status === 404) return;
  if (!res.ok) {
    const text = await res.text();
    throw new HighLevelHttpError({ step, status: res.status, bodySnippet: snippet(text) });
  }
}

export async function deleteAllContactAppointments(
  locationId: string,
  contactId: string,
): Promise<{ deleted: number; errors: string[] }> {
  const appts = await listContactAppointments(locationId, contactId);
  let deleted = 0;
  const errors: string[] = [];
  for (const a of appts) {
    try {
      await deleteAppointment(locationId, a.id);
      deleted += 1;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  return { deleted, errors };
}