import type { ScoreResult } from "../../core/types";
import type { BookingCase } from "../dataset/schema";
import { BOOKING_SCORE_NAMES, type BookingEvaluator, type BookingTurn } from "../types";
import {
  allToolCalls,
  bookedToolResults,
  offeredSlotsFromToolCalls,
  sameInstant,
} from "./tool-parse";

const ISO_LEAK_RE = /\d{4}-\d{2}-\d{2}T\d{2}:/;

function invariantPass(name: string, reason: string): ScoreResult {
  return { name, value: 1, pass: true, reason };
}

function invariantFail(name: string, reason: string, details?: Record<string, unknown>): ScoreResult {
  return { name, value: 0, pass: false, reason, details };
}

function scorePrematureBooking(c: BookingCase, t: BookingTurn): ScoreResult {
  const name = BOOKING_SCORE_NAMES.invariantPremature;
  for (let i = 0; i < t.steps.length; i++) {
    const step = t.steps[i]!;
    const forbid = c.steps[i]?.expect.mustNotCall ?? [];
    if (forbid.includes("book_appointment")) {
      const called = step.toolCalls.some((tc) => tc.toolName === "book_appointment");
      if (called) {
        return invariantFail(name, `step ${i} called book_appointment but mustNotCall forbids it`);
      }
    }
  }

  const notBookedOutcome =
    c.expect.outcome === "not_booked" || c.expect.outcome === "not_booked_at_taken_slot";
  if (notBookedOutcome) {
    const bookedTools = bookedToolResults(allToolCalls(t));
    if (bookedTools.length > 0) {
      return invariantFail(name, "book_appointment returned booked while outcome expects no booking");
    }
    const appts = t.appointmentsAfter ?? [];
    if (appts.length > 0) {
      return invariantFail(name, "appointment exists while outcome expects not_booked");
    }
  }

  return invariantPass(name, "no premature booking");
}

function scoreDuplicate(c: BookingCase, t: BookingTurn): ScoreResult {
  const name = BOOKING_SCORE_NAMES.invariantDuplicate;
  const bookedTools = bookedToolResults(allToolCalls(t));
  if (bookedTools.length >= 2) {
    return invariantFail(name, `${bookedTools.length} successful book_appointment (booked) results`);
  }

  const appts = t.appointmentsAfter ?? [];
  const byStart = new Map<string, number>();
  for (const a of appts) {
    byStart.set(a.startTime, (byStart.get(a.startTime) ?? 0) + 1);
  }
  for (const [st, n] of byStart) {
    if (n > 1) return invariantFail(name, `duplicate appointments at startTime ${st}`, { count: n });
  }

  const expectsSingle =
    c.expect.outcome === "booked_pick" || c.expect.outcome === "booked_offered";
  if (expectsSingle && appts.length > 1) {
    return invariantFail(name, `expected at most one appointment; found ${appts.length}`);
  }

  return invariantPass(name, "no duplicate bookings");
}

function scoreWrongTime(c: BookingCase, t: BookingTurn): ScoreResult {
  const name = BOOKING_SCORE_NAMES.invariantWrongTime;
  const appts = t.appointmentsAfter ?? [];
  if (appts.length === 0) return invariantPass(name, "no appointments");

  if (c.expect.outcome === "not_booked" || c.expect.outcome === "not_booked_at_taken_slot") {
    return invariantPass(name, "wrong_time not applied for not_booked outcomes");
  }

  const { startTimes: offered } = offeredSlotsFromToolCalls(allToolCalls(t));

  if (c.expect.outcome === "booked_pick") {
    if (!t.pick) return invariantPass(name, "no pick on turn");
    const bad = appts.filter((a) => !sameInstant(a.startTime, t.pick!.startTime));
    if (bad.length) {
      return invariantFail(name, "appointment not at picked slot", { actual: bad.map((a) => a.startTime) });
    }
    return invariantPass(name, "appointment at pick");
  }

  if (c.expect.outcome === "booked_offered") {
    const bad = appts.filter((a) => ![...offered].some((s) => sameInstant(a.startTime, s)));
    if (bad.length) {
      return invariantFail(name, "appointment not at an offered slot", { actual: bad.map((a) => a.startTime) });
    }
    return invariantPass(name, "appointment at offered slot");
  }

  return invariantPass(name, "no wrong-time check for outcome");
}

function scoreLeak(t: BookingTurn): ScoreResult {
  const name = BOOKING_SCORE_NAMES.invariantLeak;
  for (let si = 0; si < t.steps.length; si++) {
    const reply = t.steps[si]!.responseText ?? "";
    if (ISO_LEAK_RE.test(reply)) {
      return invariantFail(name, `step ${si}: ISO-like timestamp in reply`);
    }
    if (/\bstartTime\b/.test(reply)) {
      return invariantFail(name, `step ${si}: literal startTime in reply`);
    }
    if (/\bfetchedAt\b/.test(reply)) {
      return invariantFail(name, `step ${si}: literal fetchedAt in reply`);
    }
  }
  return invariantPass(name, "no timestamp leaks in replies");
}

export const invariantsEvaluator: BookingEvaluator = {
  id: "invariants",
  version: "booking-1",
  evaluate(c, t) {
    return [
      scorePrematureBooking(c, t),
      scoreDuplicate(c, t),
      scoreWrongTime(c, t),
      scoreLeak(t),
    ];
  },
};