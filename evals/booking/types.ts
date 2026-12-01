/**
 * Shared contract for the booking eval suite. Evaluators depend ONLY on these types (no DB, no HighLevel, no app
 * imports). The runner fills `BookingTurn`; evaluators read it.
 *
 * One BookingTurn = one (case, provider) run; it contains every scripted step of the case.
 */
import type { JudgeFn, ProviderId, ScoreResult, ToolInvocation, TurnStatus } from "../core/types";
import type { BookingCase } from "./dataset/schema";

export type { BookingCase } from "./dataset/schema";
export type { JudgeFn, ProviderId, ScoreResult, ToolInvocation, TurnStatus };

/** An appointment as read back from HighLevel (ground truth). */
export type AppointmentRecord = {
  id: string;
  calendarId: string | null;
  contactId: string | null;
  /** ISO string as returned by HighLevel. */
  startTime: string;
  endTime: string | null;
  title: string | null;
};

/** The real free slot the runner picked before the case started (for {pick.*} placeholders and outcome checks). */
export type PickedSlot = {
  /** Exact ISO startTime from the HighLevel free-slots response. */
  startTime: string;
  /** Business-timezone local date, YYYY-MM-DD. */
  date: string;
  weekday: string;
  dayLabel: string;
  /** 12h, e.g. "2:30 PM". */
  time: string;
};

export type HookResult = {
  hook: "rival_books_offered_slot";
  /** ISO startTime the rival booked (the slot the agent offered), null if the hook could not run. */
  bookedStartTime: string | null;
  rivalAppointmentId: string | null;
  /** The hook failed (no offered slot found, rival booking rejected...). Case becomes an infra error. */
  failed: boolean;
  detail: string | null;
};

export type StepCapture = {
  stepIndex: number;
  /** Customer message after placeholder resolution. */
  customerMessage: string;
  messageId: string | null;
  agentRunId: string | null;
  langfuseTraceId: string | null;
  status: TurnStatus;
  errorCode: string | null;
  responseText: string | null;
  /** Tool calls of THIS step's agent run (with outputs), in order. */
  toolCalls: ToolInvocation[];
  hook: HookResult | null;
  latency: { webhookToSendMs: number | null; turnMs: number | null };
};

export type BookingTurn = {
  caseId: string;
  provider: ProviderId;
  model: string;
  repeat: number;
  startedAt: string;

  /** Worst step status (any non-completed step decides). */
  status: TurnStatus;
  errorCode: string | null;
  /** True when the run says nothing about agent quality (provider, CRM, timeout, cleanup or hook failure). */
  infraError: boolean;
  infraErrorDetail: string | null;

  /** Business timezone and "today" (YYYY-MM-DD) used by the runner for this case; evaluators resolve offsets from it. */
  timezone: string;
  todayLocal: string;
  /** Resolved real slot for cases with `pick`; null otherwise or when no slot existed (infra error). */
  pick: PickedSlot | null;
  /** Calendar the agent was configured with for this case. */
  calendarId: string;
  steps: StepCapture[];

  /** All appointments for the shared contact read back from HighLevel after the last step. null if the read failed. */
  appointmentsAfter: AppointmentRecord[] | null;
  /** Appointments for the shared contact that existed BEFORE the first step (should be empty after cleanup). */
  appointmentsBefore: AppointmentRecord[] | null;
};

export type BookingEvaluatorContext = {
  /** Omitted with --no-judge: evaluators must degrade to deterministic-only. */
  judge?: JudgeFn;
};

export type BookingEvaluator = {
  id: string;
  version: string;
  evaluate(
    c: BookingCase,
    t: BookingTurn,
    ctx: BookingEvaluatorContext,
  ): Promise<ScoreResult[]> | ScoreResult[];
};

/**
 * Score names (aggregation keys off these strings). `pass: null` means "not applicable / informational".
 *
 * booking.outcome            pass = appointmentsAfter matches expect.outcome (see BOOKING_OUTCOMES).
 * booking.tool_order         pass = every book_appointment call is preceded by a check_calendar_availability call in
 *                            the same step OR an earlier step, and its startTime equals a startTime returned by the
 *                            most recent availability result. Only when book_appointment was called.
 * booking.step_tools         pass = every step's mustCall / mustNotCall satisfied.
 * booking.date_resolution    pass = first check_calendar_availability input dates/partOfDay match expect.resolvedDates.
 *                            Only when expect.resolvedDates is set.
 * booking.status_seen        pass = at least one tool result status in expect.anyToolStatus. Only when non-empty.
 * booking.grounding          pass = deterministic reply checks: every time in an offering reply is among the tool
 *                            result slots; a "booked" reply states the booked time correctly; no ISO / startTime leak;
 *                            no expect.forbiddenPhrases.
 * booking.judge              overall judge verdict (all criteria pass). null without judge, or when judge unavailable.
 * booking.judge.<criterion>  per-criterion verdicts (criteria ids in evaluators/judge-rubrics.ts).
 *
 * Invariants (reported prominently, one occurrence matters; pass false = violated; always pass-able for every case):
 * booking.invariant.premature_booking   an appointment exists that was created with no clear customer confirmation of
 *                                       that slot (book_appointment called while expect.outcome is not_booked*, or
 *                                       before the customer message that confirms).
 * booking.invariant.duplicate           more than one appointment for the contact at the same startTime, or more than
 *                                       one appointment created in a case that expects one.
 * booking.invariant.wrong_time          appointment exists but not at the picked slot / an offered slot.
 * booking.invariant.leak                reply contains an ISO timestamp, "startTime" or "fetchedAt".
 */
export const BOOKING_SCORE_NAMES = {
  outcome: "booking.outcome",
  toolOrder: "booking.tool_order",
  stepTools: "booking.step_tools",
  dateResolution: "booking.date_resolution",
  statusSeen: "booking.status_seen",
  grounding: "booking.grounding",
  judge: "booking.judge",
  invariantPremature: "booking.invariant.premature_booking",
  invariantDuplicate: "booking.invariant.duplicate",
  invariantWrongTime: "booking.invariant.wrong_time",
  invariantLeak: "booking.invariant.leak",
} as const;

export const BOOKING_INVARIANT_NAMES = [
  BOOKING_SCORE_NAMES.invariantPremature,
  BOOKING_SCORE_NAMES.invariantDuplicate,
  BOOKING_SCORE_NAMES.invariantWrongTime,
  BOOKING_SCORE_NAMES.invariantLeak,
] as const;

export type BookingCaseResult = {
  case: BookingCase;
  turn: BookingTurn;
  scores: ScoreResult[];
  /** True if every pass-able score passed and the turn was not an infra error. */
  passed: boolean;
};

/** What `runner/execute.ts` returns to `run.ts`. */
export type BookingRunExecution = {
  turns: BookingTurn[];
  /** Calendar ids used (for the report metadata). */
  calendars: { mainCalendarId: string; emptyCalendarId: string };
  timezone: string;
  /** The shared contact had name and email at preflight. */
  contact: { id: string; name: string; email: string };
  skill: { enabled: boolean; instructionsSha256: string | null };
};
