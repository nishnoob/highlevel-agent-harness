/**
 * Booking eval preflight env (set in `.env.local` alongside the retrieval/handover EVAL_* vars):
 *
 *   EVAL_BOOKING_EMPTY_CALENDAR_ID   — always-empty sandbox calendar for `no_availability` cases
 *   EVAL_BOOKING_RIVAL_CONTACT_ID  — second HighLevel contact used by the rival booking hook
 *
 * Also required: `HIGHLEVEL_LOCATION_ID`, `DATABASE_URL`, `OPENROUTER_API_KEY`, and the usual
 * `EVAL_HIGHLEVEL_*` overrides if you pin the sandbox contact/conversation ids.
 */
import { sql } from "drizzle-orm";

import { getContact } from "@/lib/crm/contacts";
import { getLocationAccessToken } from "@/lib/crm/auth";
import { getDb } from "@/lib/db/client";
import { readAgentConfig } from "@/lib/db/config";
import { OPENROUTER_ENV_KEY } from "@/lib/llm/catalog";

import { PRECHECK_DAYS, PARTS_OF_DAY, type CasePartOfDay } from "../dataset/schema";

import { deleteAllContactAppointments, getFreeSlots, getCalendar } from "./calendar";
import {
  readBookingSkillStatus,
  readMainCalendarId,
  repairCalendarIfNeeded,
} from "./settings";
import {
  addCalendarDays,
  endOfLocalDay,
  pickEarliestSlot,
  slotInPartOfDay,
  startOfLocalDay,
  todayLocal,
  BOOKING_TIMEZONE,
} from "./slots";
import { resetConversationForCase } from "../../retrieval/runner/case-reset";
import { classifyRun, waitForRun, waitForWebhook } from "../../retrieval/runner/capture";
import { sendWarmup } from "../../retrieval/runner/highlevel-inbound";
import { ensureEvalContactAndConversation, type EvalContext } from "../../retrieval/runner/setup";
import { PreflightError, type BookingPreflightReport, type PreflightCheck } from "./execute";
import { WEBHOOK_TIMEOUT_MS } from "./run-case";

export type BookingPreflightResult = BookingPreflightReport & {
  mainCalendarId: string | null;
  emptyCalendarId: string | null;
  timezone: string;
  contact: { id: string; name: string; email: string } | null;
  skill: { enabled: boolean; instructionsSha256: string | null } | null;
};

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`${name} is not set in .env.local`);
  return v;
}

export async function runBookingPreflight(runId: string): Promise<BookingPreflightResult> {
  const report: BookingPreflightResult = {
    checks: [],
    ctx: null,
    warmup: null,
    mainCalendarId: null,
    emptyCalendarId: null,
    timezone: BOOKING_TIMEZONE,
    contact: null,
    skill: null,
  };

  const pass = (name: string, detail: string) => report.checks.push({ name, ok: true, detail });
  const fail = (name: string, detail: string): never => {
    report.checks.push({ name, ok: false, detail });
    throw new PreflightError(`preflight failed [${name}]: ${detail}`, report);
  };

  try {
    await getDb().execute(sql`SELECT 1`);
    pass("database", "DATABASE_URL reachable");
  } catch (err) {
    fail("database", `DATABASE_URL not reachable: ${errMessage(err)}`);
  }

  const stored = await readAgentConfig();
  if (!stored) fail("agent-config", "no agent config stored: save one from Model & Prompt first");
  else pass("agent-config", `stored config ${stored.provider}/${stored.model}`);

  const skillStatus = await readBookingSkillStatus();
  report.skill = {
    enabled: skillStatus.enabled,
    instructionsSha256: skillStatus.instructionsSha256,
  };
  if (!skillStatus.enabled || !skillStatus.hasCheckTool || !skillStatus.hasBookTool) {
    fail(
      "booking-skill",
      "appointment_booking skill disabled or check_calendar_availability / book_appointment not assigned",
    );
  }
  pass("booking-skill", "appointment_booking enabled with calendar tools");

  let emptyCalendarId = "";
  let rivalContactId = "";
  try {
    emptyCalendarId = requireEnv("EVAL_BOOKING_EMPTY_CALENDAR_ID");
    rivalContactId = requireEnv("EVAL_BOOKING_RIVAL_CONTACT_ID");
    pass("booking-env", "EVAL_BOOKING_EMPTY_CALENDAR_ID and EVAL_BOOKING_RIVAL_CONTACT_ID present");
  } catch (err) {
    fail("booking-env", errMessage(err));
  }
  report.emptyCalendarId = emptyCalendarId;

  const mainCalendarId = await readMainCalendarId();
  report.mainCalendarId = mainCalendarId;
  if (!mainCalendarId) {
    fail("calendar-settings", "no calendarId in tool_settings['calendar']; pick a main calendar in Skills");
  }
  pass("calendar-settings", `main calendarId ${mainCalendarId}`);

  const repair = await repairCalendarIfNeeded();
  pass("calendar-swap-repair", repair.repaired ? repair.detail : repair.detail);

  if (!process.env[OPENROUTER_ENV_KEY]?.trim()) {
    fail("openrouter", `${OPENROUTER_ENV_KEY} is not set in .env.local`);
  }
  pass("openrouter", `${OPENROUTER_ENV_KEY} present`);

  const locationId = process.env.HIGHLEVEL_LOCATION_ID?.trim();
  if (!locationId) fail("highlevel-token", "HIGHLEVEL_LOCATION_ID is not set in .env.local");
  const token = await getLocationAccessToken(locationId as string);
  if ("error" in token) fail("highlevel-token", token.error ?? "no token");
  pass("highlevel-token", "location access token resolved");

  let ctx: EvalContext;
  try {
    ctx = await ensureEvalContactAndConversation();
  } catch (err) {
    return fail("eval-contact", errMessage(err));
  }
  report.ctx = ctx;
  pass("eval-contact", `contact ${ctx.contactId}, conversation ${ctx.conversationId}`);

  const sharedContact = await getContact(ctx.locationId, ctx.contactId);
  if ("error" in sharedContact) {
    fail("eval-contact-profile", `could not read sandbox contact: ${sharedContact.error}`);
  } else {
    const name = sharedContact.contact.contactName?.trim() ?? "";
    const email = sharedContact.contact.contactEmail?.trim() ?? "";
    if (!name || !email) {
      fail(
        "eval-contact-profile",
        "sandbox contact needs a non-empty name and email in HighLevel (eval resets rely on local contact fields)",
      );
    }
    report.contact = { id: ctx.contactId, name, email };
    pass("eval-contact-profile", `${name} <${email}>`);
  }

  if (rivalContactId === ctx.contactId) {
    fail(
      "rival-contact",
      `EVAL_BOOKING_RIVAL_CONTACT_ID (${rivalContactId}) is the same as the shared eval contact. ` +
        "The rival must be a DIFFERENT HighLevel contact (with a name and email), otherwise the slot_taken hook would book " +
        "the slot for the same contact and the agent would see already_booked instead of slot_taken.",
    );
  }
  const rival = await getContact(ctx.locationId, rivalContactId);
  if ("error" in rival) {
    fail("rival-contact", `EVAL_BOOKING_RIVAL_CONTACT_ID not readable: ${rival.error}`);
  }
  pass("rival-contact", `rival contact ${rivalContactId}`);

  try {
    await getCalendar(ctx.locationId, mainCalendarId);
    await getCalendar(ctx.locationId, emptyCalendarId);
    pass("calendars-exist", "main and empty calendars resolve via API");
  } catch (err) {
    fail("calendars-exist", errMessage(err));
  }

  const today = todayLocal(BOOKING_TIMEZONE);
  const rangeStart = startOfLocalDay(addCalendarDays(today, 1, BOOKING_TIMEZONE) ?? today, BOOKING_TIMEZONE);
  const rangeEnd = endOfLocalDay(
    addCalendarDays(today, PRECHECK_DAYS, BOOKING_TIMEZONE) ?? today,
    BOOKING_TIMEZONE,
  );
  if (!rangeStart || !rangeEnd) {
    fail("calendar-slots", "could not compute local precheck date range");
  }

  let mainSlots: Record<string, string[]>;
  try {
    mainSlots = await getFreeSlots(
      ctx.locationId,
      mainCalendarId,
      rangeStart!,
      rangeEnd!,
      BOOKING_TIMEZONE,
    );
  } catch (err) {
    fail("calendar-slots", `could not fetch main calendar free slots: ${errMessage(err)}`);
  }

  const missingSlots: string[] = [];
  for (let offset = 1; offset <= PRECHECK_DAYS; offset++) {
    const date = addCalendarDays(today, offset, BOOKING_TIMEZONE);
    if (!date) continue;
    const missingParts: string[] = [];
    for (const part of PARTS_OF_DAY) {
      const has = (mainSlots![date] ?? []).some((iso) =>
        slotInPartOfDay(iso, part as CasePartOfDay, BOOKING_TIMEZONE),
      );
      if (!has) {
        const picked = pickEarliestSlot(mainSlots!, { daysFromToday: offset, partOfDay: part }, BOOKING_TIMEZONE, today);
        if (!picked) missingParts.push(part);
      }
    }
    if (missingParts.length > 0) {
      const weekday = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
        timeZone: "UTC",
        weekday: "long",
      });
      missingSlots.push(`${date} (${weekday}, +${offset}): no ${missingParts.join(", ")} slots`);
    }
  }
  if (missingSlots.length > 0) {
    fail(
      "calendar-slots",
      `main calendar needs free morning (before 12:00), afternoon (12:00-17:00) and evening (17:00+) slots on EVERY ` +
        `day for the next ${PRECHECK_DAYS} days, weekends included. Missing: ${missingSlots.join("; ")}. ` +
        "Fix the calendar's availability in HighLevel (open hours for all 7 days, check minimum scheduling notice and buffers).",
    );
  }
  pass(
    "calendar-slots",
    `morning, afternoon and evening slots on days +1..+${PRECHECK_DAYS} (${BOOKING_TIMEZONE})`,
  );

  const emptyRangeStart = startOfLocalDay(today, BOOKING_TIMEZONE);
  const emptyRangeEnd = endOfLocalDay(addCalendarDays(today, 13, BOOKING_TIMEZONE) ?? today, BOOKING_TIMEZONE);
  if (!emptyRangeStart || !emptyRangeEnd) {
    fail("empty-calendar", "could not compute empty-calendar check range");
  }
  let emptySlots: Record<string, string[]>;
  try {
    emptySlots = await getFreeSlots(
      ctx.locationId,
      emptyCalendarId,
      emptyRangeStart!,
      emptyRangeEnd!,
      BOOKING_TIMEZONE,
    );
  } catch (err) {
    fail("empty-calendar", `could not fetch empty calendar slots: ${errMessage(err)}`);
  }
  const emptyCount = Object.values(emptySlots!).reduce((n, t) => n + t.length, 0);
  if (emptyCount > 0) {
    fail(
      "empty-calendar",
      `EVAL_BOOKING_EMPTY_CALENDAR_ID must have zero free slots for the next 14 days (found ${emptyCount})`,
    );
  }
  pass("empty-calendar", "no free slots on empty sandbox calendar for 14 days");

  const sharedCleanup = await deleteAllContactAppointments(ctx.locationId, ctx.contactId);
  const rivalCleanup = await deleteAllContactAppointments(ctx.locationId, rivalContactId);
  pass(
    "appointment-cleanup",
    `removed ${sharedCleanup.deleted} shared + ${rivalCleanup.deleted} rival appointment(s) before run`,
  );
  if (sharedCleanup.errors.length > 0 || rivalCleanup.errors.length > 0) {
    fail(
      "appointment-cleanup",
      `delete errors: ${[...sharedCleanup.errors, ...rivalCleanup.errors].join("; ")}`,
    );
  }

  const resetBase = { ...ctx, provider: "preflight", runId, history: [] };
  await resetConversationForCase({ ...resetBase, caseId: "warmup-pre" });

  let warmupMessageId: string;
  try {
    ({ messageId: warmupMessageId } = await sendWarmup(ctx));
  } catch (err) {
    return fail("warmup-inbound", errMessage(err));
  }

  const sentAt = Date.now();
  const webhookAt = await waitForWebhook(warmupMessageId, WEBHOOK_TIMEOUT_MS);
  if (!webhookAt) {
    return fail(
      "warmup-webhook",
      "webhook not received: is your production server up and is the ngrok URL registered in the HighLevel app?",
    );
  }
  const webhookMs = Date.now() - sentAt;

  const run = await waitForRun(warmupMessageId);
  const classified = classifyRun(run);
  report.warmup = { messageId: warmupMessageId, webhookMs, runStatus: run?.status ?? "none" };
  if (classified.status !== "completed" || classified.infraError) {
    fail(
      "warmup-turn",
      `warm-up turn did not complete cleanly (status=${classified.status}, error=${classified.errorCode ?? "none"}): ${classified.infraErrorDetail ?? "see server logs"}`,
    );
  }
  pass("warmup", `webhook after ${(webhookMs / 1000).toFixed(1)}s, turn ${classified.status}`);

  await resetConversationForCase({ ...resetBase, caseId: "warmup" });
  return report;
}