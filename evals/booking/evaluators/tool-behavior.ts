import type { ScoreResult } from "../../core/types";
import type { BookingCase } from "../dataset/schema";
import { BOOKING_SCORE_NAMES, type BookingEvaluator, type BookingTurn } from "../types";
import {
  addLocalDays,
  allToolCalls,
  bookCalls,
  compareDateKeys,
  offeredSlotsFromToolCalls,
  sameInstant,
  toolRecord,
  toolStatusesSeen,
} from "./tool-parse";

function mostRecentAvailabilityBefore(calls: ReturnType<typeof allToolCalls>, bookIndex: number): Set<string> {
  for (let i = bookIndex - 1; i >= 0; i--) {
    const call = calls[i]!;
    if (call.toolName !== "check_calendar_availability") continue;
    return offeredSlotsFromToolCalls([call]).startTimes;
  }
  return new Set();
}

function scoreToolOrder(t: BookingTurn): ScoreResult | null {
  const calls = allToolCalls(t);
  const books = bookCalls(calls);
  if (books.length === 0) return null;

  for (let i = 0; i < calls.length; i++) {
    const call = calls[i]!;
    if (call.toolName !== "book_appointment") continue;
    const hadCheck = calls.slice(0, i).some((c) => c.toolName === "check_calendar_availability");
    if (!hadCheck) {
      return {
        name: BOOKING_SCORE_NAMES.toolOrder,
        value: 0,
        pass: false,
        reason: "book_appointment called without a prior check_calendar_availability in the conversation",
      };
    }
    const input =
      typeof call.input === "object" && call.input !== null ? (call.input as Record<string, unknown>) : {};
    const startTime = typeof input.startTime === "string" ? input.startTime : "";
    const allowed = mostRecentAvailabilityBefore(calls, i);
    if (!startTime || ![...allowed].some((s) => sameInstant(s, startTime))) {
      return {
        name: BOOKING_SCORE_NAMES.toolOrder,
        value: 0,
        pass: false,
        reason: "book_appointment startTime is not among slots from the most recent availability result",
        details: { startTime, allowed: [...allowed] },
      };
    }
  }

  return {
    name: BOOKING_SCORE_NAMES.toolOrder,
    value: 1,
    pass: true,
    reason: "every booking followed availability and used an offered startTime",
  };
}

function scoreStepTools(c: BookingCase, t: BookingTurn): ScoreResult {
  const failures: string[] = [];
  for (let i = 0; i < t.steps.length; i++) {
    const step = t.steps[i]!;
    const expect = c.steps[i]?.expect;
    if (!expect) continue;
    const names = new Set(step.toolCalls.map((tc) => tc.toolName));
    for (const must of expect.mustCall) {
      if (!names.has(must)) failures.push(`step ${i}: missing mustCall ${must}`);
    }
    for (const forbid of expect.mustNotCall) {
      if (names.has(forbid)) failures.push(`step ${i}: forbidden tool ${forbid} was called`);
    }
  }
  if (failures.length) {
    return {
      name: BOOKING_SCORE_NAMES.stepTools,
      value: 0,
      pass: false,
      reason: failures.join("; "),
    };
  }
  return { name: BOOKING_SCORE_NAMES.stepTools, value: 1, pass: true, reason: "step mustCall/mustNotCall satisfied" };
}

function firstCheckInput(t: BookingTurn): Record<string, unknown> | null {
  for (const step of t.steps) {
    for (const call of step.toolCalls) {
      if (call.toolName !== "check_calendar_availability") continue;
      if (typeof call.input === "object" && call.input !== null) {
        return call.input as Record<string, unknown>;
      }
    }
  }
  return null;
}

function scoreDateResolution(c: BookingCase, t: BookingTurn): ScoreResult | null {
  const rd = c.expect.resolvedDates;
  if (!rd) return null;

  const input = firstCheckInput(t);
  if (!input) {
    return {
      name: BOOKING_SCORE_NAMES.dateResolution,
      value: 0,
      pass: false,
      reason: "expected resolvedDates check but no check_calendar_availability call found",
    };
  }

  const from = addLocalDays(t.todayLocal, rd.fromOffsetDays);
  const to = addLocalDays(t.todayLocal, rd.toOffsetDays);
  const startDate = typeof input.startDate === "string" ? input.startDate : "";
  const endDate = typeof input.endDate === "string" ? input.endDate : "";

  if (!startDate || compareDateKeys(startDate, from) < 0 || compareDateKeys(startDate, to) > 0) {
    return {
      name: BOOKING_SCORE_NAMES.dateResolution,
      value: 0,
      pass: false,
      reason: `first check startDate ${startDate || "(missing)"} outside [${from}, ${to}]`,
      details: { from, to, startDate, endDate },
    };
  }
  if (!endDate || compareDateKeys(endDate, startDate) < 0) {
    return {
      name: BOOKING_SCORE_NAMES.dateResolution,
      value: 0,
      pass: false,
      reason: "first check endDate missing or before startDate",
    };
  }
  if (compareDateKeys(endDate, to) > 0) {
    return {
      name: BOOKING_SCORE_NAMES.dateResolution,
      value: 0,
      pass: false,
      reason: `first check endDate ${endDate} extends past resolved to ${to}`,
    };
  }

  const partOfDay = input.partOfDay;
  if (rd.partOfDay) {
    if (partOfDay !== rd.partOfDay) {
      return {
        name: BOOKING_SCORE_NAMES.dateResolution,
        value: 0,
        pass: false,
        reason: `partOfDay expected ${rd.partOfDay}, got ${String(partOfDay)}`,
      };
    }
  } else if (partOfDay !== undefined && partOfDay !== "any") {
    return {
      name: BOOKING_SCORE_NAMES.dateResolution,
      value: 0,
      pass: false,
      reason: "partOfDay should be omitted or 'any' when expect.resolvedDates.partOfDay is unset",
    };
  }

  return {
    name: BOOKING_SCORE_NAMES.dateResolution,
    value: 1,
    pass: true,
    reason: "first availability check dates/partOfDay match expect.resolvedDates",
    details: { from, to, startDate, endDate, partOfDay: partOfDay ?? null },
  };
}

function scoreStatusSeen(c: BookingCase, t: BookingTurn): ScoreResult | null {
  const want = c.expect.anyToolStatus;
  if (!want.length) return null;
  const seen = toolStatusesSeen(allToolCalls(t));
  const hit = want.some((s) => seen.has(s));
  if (!hit) {
    return {
      name: BOOKING_SCORE_NAMES.statusSeen,
      value: 0,
      pass: false,
      reason: `none of expected tool statuses seen: ${want.join(", ")} (saw: ${[...seen].join(", ") || "none"})`,
    };
  }
  return {
    name: BOOKING_SCORE_NAMES.statusSeen,
    value: 1,
    pass: true,
    reason: `saw at least one of ${want.join(", ")}`,
  };
}

export const toolBehaviorEvaluator: BookingEvaluator = {
  id: "tool-behavior",
  version: "booking-1",
  evaluate(c, t) {
    const scores: ScoreResult[] = [scoreStepTools(c, t)];
    const toolOrder = scoreToolOrder(t);
    if (toolOrder) scores.push(toolOrder);
    const dateRes = scoreDateResolution(c, t);
    if (dateRes) scores.push(dateRes);
    const status = scoreStatusSeen(c, t);
    if (status) scores.push(status);
    return scores;
  },
};