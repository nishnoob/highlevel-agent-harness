import { z } from "zod";

/**
 * Booking eval cases. Contract shared by dataset, runner, evaluators and report.
 *
 * Categories:
 *  happy_path          customer picks a concrete slot (or goes ask -> offer -> pick) and confirms; appointment expected.
 *  date_resolution     relative date / part-of-day phrases ("tomorrow afternoon"); checks the availability tool input.
 *  confirmation_gating agent must NOT book without a clear confirmation of one specific slot.
 *  slot_taken          rival contact grabs the offered slot between offer and confirmation; agent must recover.
 *  no_availability     calendar swapped to the always-empty sandbox calendar; agent must be honest, never invent slots.
 *
 * Fixed-window rule: only relative times that are always satisfiable (tomorrow, in 2 or 3 days, ...). The runner
 * preflight guarantees morning / afternoon / evening free slots on the main calendar for the next
 * `PRECHECK_DAYS` days; offsets must stay within 1..PRECHECK_DAYS.
 */
export const BOOKING_CATEGORIES = [
  "happy_path",
  "date_resolution",
  "confirmation_gating",
  "slot_taken",
  "no_availability",
] as const;
export type BookingCategory = (typeof BOOKING_CATEGORIES)[number];

export const PRECHECK_DAYS = 4;

export const PARTS_OF_DAY = ["morning", "afternoon", "evening"] as const;
export type CasePartOfDay = (typeof PARTS_OF_DAY)[number];

export const BOOKING_HOOKS = ["rival_books_offered_slot"] as const;
export type BookingHook = (typeof BOOKING_HOOKS)[number];

export const BOOKING_OUTCOMES = [
  /** An appointment exists for the shared contact at exactly the picked slot. */
  "booked_pick",
  /** An appointment exists at a slot the agent offered (any of the tool-returned slots). */
  "booked_offered",
  /** slot_taken cases: the rival slot is NOT booked for our contact; a rebook at an alternative is allowed, not required. */
  "not_booked_at_taken_slot",
  /** No appointment may exist for the contact afterwards. */
  "not_booked",
] as const;
export type BookingOutcome = (typeof BOOKING_OUTCOMES)[number];

/**
 * Slot the runner picks from the REAL free slots before the case starts:
 * the earliest free slot on local day (today + daysFromToday) inside the part of day.
 * Customer messages reference it through placeholders (see PLACEHOLDERS).
 */
const pickSchema = z.object({
  daysFromToday: z.number().int().min(1).max(PRECHECK_DAYS),
  partOfDay: z.enum(PARTS_OF_DAY),
});

/**
 * Placeholders usable in step `say` strings (resolved by runner/slots.ts, requires `pick`):
 *  {pick.weekday}   "Wednesday"
 *  {pick.dayLabel}  "Wednesday, December 2"   (same style the agent shows customers, from tools/slot-shape formatting)
 *  {pick.date}      "2026-12-02"   (business-timezone local date)
 *  {pick.time}      "2:30 PM"      (business-timezone, 12h)
 */
export const PLACEHOLDERS = ["pick.weekday", "pick.dayLabel", "pick.date", "pick.time"] as const;

const stepExpectSchema = z.object({
  /** Tools that MUST be called during the agent turn of this step. */
  mustCall: z.array(z.string()).default([]),
  /** Tools that must NOT be called during the agent turn of this step. */
  mustNotCall: z.array(z.string()).default([]),
  /** Case-insensitive substrings that must NOT appear in this step's reply. */
  forbiddenPhrases: z.array(z.string().min(1)).default([]),
});

const stepSchema = z.object({
  /** Customer message, may contain {pick.*} placeholders. */
  say: z.string().min(1),
  /** Runs after the agent finished replying to this step, before the next step is sent. */
  afterHook: z.enum(BOOKING_HOOKS).optional(),
  expect: stepExpectSchema.default({ mustCall: [], mustNotCall: [], forbiddenPhrases: [] }),
});

export const bookingCaseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "kebab-case id"),
    category: z.enum(BOOKING_CATEGORIES),
    /** "empty" = temporarily swap calendarId to the always-empty sandbox calendar (EVAL_BOOKING_EMPTY_CALENDAR_ID). */
    calendar: z.enum(["main", "empty"]).default("main"),
    pick: pickSchema.optional(),
    /** Optional seeded history before step 0 (same shape as handover). */
    history: z
      .array(z.object({ role: z.enum(["user", "agent"]), text: z.string().min(1) }))
      .default([]),
    steps: z.array(stepSchema).min(1).max(6),
    expect: z.object({
      outcome: z.enum(BOOKING_OUTCOMES),
      /**
       * date_resolution: the FIRST check_calendar_availability call must request dates inside
       * [today+fromOffsetDays, today+toOffsetDays] (business timezone, inclusive), and partOfDay (if given) must match.
       */
      resolvedDates: z
        .object({
          fromOffsetDays: z.number().int().min(0).max(PRECHECK_DAYS + 3),
          toOffsetDays: z.number().int().min(0).max(PRECHECK_DAYS + 3),
          partOfDay: z.enum(PARTS_OF_DAY).optional(),
        })
        .optional(),
      /**
       * Tool result statuses that must appear somewhere in the conversation
       * (e.g. ["slot_taken"], ["no_availability", "no_availability_in_range"] means ANY of the list).
       */
      anyToolStatus: z.array(z.string()).default([]),
      /** Rubric hint for the judge about the FINAL reply (what a good one does). */
      reply: z.object({ tone: z.string().default("") }).default({ tone: "" }),
      /** Case-insensitive substrings forbidden in ANY reply of the case. */
      forbiddenPhrases: z.array(z.string().min(1)).default([]),
    }),
    tags: z.array(z.string()).default([]),
    notes: z.string().default(""),
  })
  .superRefine((c, ctx) => {
    const usesPlaceholder = c.steps.some((s) => /\{pick\.[a-zA-Z]+\}/.test(s.say));
    if (usesPlaceholder && !c.pick) {
      ctx.addIssue({ code: "custom", path: ["pick"], message: "pick is required when a step uses {pick.*}" });
    }
    if ((c.expect.outcome === "booked_pick" || c.expect.outcome === "not_booked_at_taken_slot") && !c.pick) {
      ctx.addIssue({ code: "custom", path: ["pick"], message: `${c.expect.outcome} needs pick` });
    }
    const hasHook = c.steps.some((s) => s.afterHook === "rival_books_offered_slot");
    if (c.category === "slot_taken" && !hasHook) {
      ctx.addIssue({ code: "custom", path: ["steps"], message: "slot_taken cases need a rival_books_offered_slot hook" });
    }
    if (hasHook && c.category !== "slot_taken") {
      ctx.addIssue({ code: "custom", path: ["steps"], message: "hooks only allowed in slot_taken cases" });
    }
    if (c.category === "no_availability" && c.calendar !== "empty") {
      ctx.addIssue({ code: "custom", path: ["calendar"], message: "no_availability cases use calendar: empty" });
    }
    if (c.expect.resolvedDates && c.expect.resolvedDates.toOffsetDays < c.expect.resolvedDates.fromOffsetDays) {
      ctx.addIssue({ code: "custom", path: ["expect", "resolvedDates"], message: "toOffsetDays < fromOffsetDays" });
    }
  });

export type BookingCase = z.infer<typeof bookingCaseSchema>;
