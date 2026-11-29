import { getLocationAccessToken } from "@/lib/crm/auth";
import { withSpan } from "@/lib/observability/with-span";

const API_BASE = "https://services.leadconnectorhq.com";
const CALENDAR_API_VERSION = "2021-04-15";
const LOCATION_API_VERSION = "2021-07-28";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLOT_CONFLICT_RE = /slot|available|booked|conflict|already/i;

type HighlevelRequestResult =
  | { ok: true; status: number; body: Record<string, unknown> }
  | { error: string; status?: number; body?: Record<string, unknown> };

type HighlevelRequestOptions = {
  spanName: string;
  method?: "GET" | "POST" | "PUT";
  path: string;
  version: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: Record<string, unknown>;
};

function buildUrl(path: string, query?: HighlevelRequestOptions["query"]) {
  const url = new URL(`${API_BASE}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url;
}

function apiMessage(body: Record<string, unknown>): string {
  const msg = body.message ?? body.error ?? body.msg;
  return typeof msg === "string" ? msg : "request failed";
}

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

function slotDurationMinutes(calendar: Record<string, unknown>): number | null {
  const duration = typeof calendar.slotDuration === "number" ? calendar.slotDuration : null;
  if (duration === null) return null;
  return calendar.slotDurationUnit === "hours" ? duration * 60 : duration;
}

function isSlotConflict(httpStatus: number, message: string): boolean {
  if (httpStatus === 409) return true;
  if (httpStatus === 400 || httpStatus === 422) {
    return SLOT_CONFLICT_RE.test(message);
  }
  return false;
}

async function highlevelRequest(
  locationId: string,
  options: HighlevelRequestOptions,
): Promise<HighlevelRequestResult> {
  const tokenResult = await getLocationAccessToken(locationId);
  if ("error" in tokenResult) {
    return { error: tokenResult.error ?? "no access token" };
  }

  const method = options.method ?? "GET";
  const url = buildUrl(options.path, options.query);

  return withSpan(
    options.spanName,
    { method, path: options.path },
    async () => {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${tokenResult.token}`,
        Version: options.version,
        Accept: "application/json",
      };
      if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      const res = await fetch(url, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

      if (!res.ok) {
        return {
          error: apiMessage(body) || `${options.spanName} failed (HTTP ${res.status})`,
          status: res.status,
          body,
        };
      }

      return { ok: true as const, status: res.status, body };
    },
    (result, _durationMs) => ({
      http_status: "status" in result ? result.status : undefined,
    }),
  );
}

function normalizeFreeSlots(body: Record<string, unknown>): Record<string, string[]> {
  const slotsByDate: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(body)) {
    if (!DATE_KEY_RE.test(key)) continue;
    const day = asRecord(value);
    const rawSlots = day.slots ?? (Array.isArray(value) ? value : []);
    if (!Array.isArray(rawSlots)) continue;
    const slots = rawSlots.filter((s): s is string => typeof s === "string");
    if (slots.length > 0) {
      slotsByDate[key] = slots;
    }
  }
  return slotsByDate;
}

export async function listCalendars(
  locationId: string,
): Promise<
  | {
      calendars: Array<{
        id: string;
        name: string;
        slotDurationMinutes: number | null;
        isActive: boolean | null;
      }>;
    }
  | { error: string }
> {
  const result = await highlevelRequest(locationId, {
    spanName: "highlevel.calendars.list",
    path: "/calendars/",
    version: CALENDAR_API_VERSION,
    query: { locationId },
  });
  if ("error" in result) {
    return { error: result.error };
  }

  const raw = result.body.calendars;
  if (!Array.isArray(raw)) {
    return { error: "unexpected list calendars response" };
  }

  const calendars = raw
    .map((item) => {
      const c = asRecord(item);
      const id = asString(c.id);
      if (!id) return null;
      const name = asString(c.name) ?? asString(c.calendarName) ?? id;
      const isActive = typeof c.isActive === "boolean" ? c.isActive : null;
      return {
        id,
        name,
        slotDurationMinutes: slotDurationMinutes(c),
        isActive,
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  return { calendars };
}

export async function getCalendar(
  locationId: string,
  calendarId: string,
): Promise<
  | {
      calendar: {
        id: string;
        name: string;
        slotDurationMinutes: number | null;
        timezone: string | null;
      };
    }
  | { error: string }
> {
  const result = await highlevelRequest(locationId, {
    spanName: "highlevel.calendars.get",
    path: `/calendars/${calendarId}`,
    version: CALENDAR_API_VERSION,
  });
  if ("error" in result) {
    return { error: result.error };
  }

  const c = asRecord(result.body.calendar ?? result.body);
  const id = asString(c.id) ?? calendarId;
  const name = asString(c.name) ?? asString(c.calendarName) ?? id;
  const timezone =
    asString(c.timezone) ??
    asString(c.selectedTimezone) ??
    asString(c.availabilityTimezone) ??
    null;

  return {
    calendar: {
      id,
      name,
      slotDurationMinutes: slotDurationMinutes(c),
      timezone,
    },
  };
}

export async function getCalendarFreeSlots(
  locationId: string,
  calendarId: string,
  range: { startDate: Date; endDate: Date; timezone: string },
): Promise<{ slotsByDate: Record<string, string[]> } | { error: string }> {
  const result = await highlevelRequest(locationId, {
    spanName: "highlevel.calendars.free_slots",
    path: `/calendars/${calendarId}/free-slots`,
    version: CALENDAR_API_VERSION,
    query: {
      startDate: range.startDate.getTime(),
      endDate: range.endDate.getTime(),
      timezone: range.timezone,
    },
  });
  if ("error" in result) {
    return { error: result.error };
  }

  return { slotsByDate: normalizeFreeSlots(result.body) };
}

export type CreateAppointmentParams = {
  calendarId: string;
  contactId: string;
  startTime: string;
  endTime: string;
  title?: string;
  assignedUserId?: string;
};

export type CreateAppointmentResult =
  | { status: "created"; appointmentId: string; startTime: string; endTime: string }
  | { status: "conflict"; httpStatus: number; message: string }
  | { status: "error"; httpStatus: number; message: string };

export async function createAppointment(
  locationId: string,
  params: CreateAppointmentParams,
): Promise<CreateAppointmentResult> {
  const payload: Record<string, unknown> = {
    calendarId: params.calendarId,
    locationId,
    contactId: params.contactId,
    startTime: params.startTime,
    endTime: params.endTime,
    appointmentStatus: "confirmed",
    ignoreDateRange: false,
    toNotify: true,
  };
  if (params.title !== undefined) payload.title = params.title;
  if (params.assignedUserId !== undefined) payload.assignedUserId = params.assignedUserId;

  const result = await highlevelRequest(locationId, {
    spanName: "highlevel.calendars.create_appointment",
    method: "POST",
    path: "/calendars/events/appointments",
    version: CALENDAR_API_VERSION,
    body: payload,
  });

  if (!("error" in result)) {
    const event = asRecord(result.body.event ?? result.body.appointment ?? result.body);
    const appointmentId = asString(event.id);
    const startTime = timeValue(event.startTime) ?? params.startTime;
    const endTime = timeValue(event.endTime) ?? params.endTime;
    if (!appointmentId) {
      return {
        status: "error",
        httpStatus: result.status,
        message: "appointment created but response missing id",
      };
    }
    return { status: "created", appointmentId, startTime, endTime };
  }

  const httpStatus = result.status ?? 0;
  const message = result.error;
  if (isSlotConflict(httpStatus, message)) {
    return { status: "conflict", httpStatus, message };
  }
  return { status: "error", httpStatus, message };
}

export async function listContactAppointments(
  locationId: string,
  contactId: string,
): Promise<
  | {
      appointments: Array<{
        id: string;
        calendarId: string | null;
        startTime: string;
        endTime: string | null;
        status: string | null;
      }>;
    }
  | { error: string }
> {
  const result = await highlevelRequest(locationId, {
    spanName: "highlevel.calendars.contact_appointments",
    path: `/contacts/${contactId}/appointments`,
    version: LOCATION_API_VERSION,
  });
  if ("error" in result) {
    return { error: result.error };
  }

  const raw =
    (Array.isArray(result.body.events) ? result.body.events : null) ??
    (Array.isArray(result.body.appointments) ? result.body.appointments : null) ??
    (Array.isArray(result.body.data) ? result.body.data : []);

  const appointments = raw
    .map((item) => {
      const a = asRecord(item);
      const id = asString(a.id);
      if (!id) return null;
      const startTime = timeValue(a.startTime);
      if (!startTime) return null;
      const status =
        asString(a.appointmentStatus) ?? asString(a.status) ?? null;
      return {
        id,
        calendarId: asString(a.calendarId),
        startTime,
        endTime: timeValue(a.endTime),
        status,
      };
    })
    .filter((a): a is NonNullable<typeof a> => a !== null);

  return { appointments };
}

export async function getLocationTimezone(
  locationId: string,
): Promise<{ timezone: string } | { error: string }> {
  const result = await highlevelRequest(locationId, {
    spanName: "highlevel.locations.get_timezone",
    path: `/locations/${locationId}`,
    version: LOCATION_API_VERSION,
  });
  if ("error" in result) {
    return { error: result.error };
  }

  const location = asRecord(result.body.location ?? result.body);
  const timezone = asString(location.timezone);
  if (!timezone) {
    return { error: "location response missing timezone" };
  }
  return { timezone };
}