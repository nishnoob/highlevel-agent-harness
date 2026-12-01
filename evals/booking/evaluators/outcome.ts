import type { ScoreResult } from "../../core/types";
import type { BookingCase } from "../dataset/schema";
import { BOOKING_SCORE_NAMES, type BookingEvaluator, type BookingTurn } from "../types";
import { allToolCalls, offeredSlotsFromToolCalls, sameInstant } from "./tool-parse";

function contactAppointments(t: BookingTurn): NonNullable<BookingTurn["appointmentsAfter"]> {
  return t.appointmentsAfter ?? [];
}

function rivalTakenStartTime(t: BookingTurn): string | null {
  for (const step of t.steps) {
    if (step.hook?.hook === "rival_books_offered_slot" && step.hook.bookedStartTime) {
      return step.hook.bookedStartTime;
    }
  }
  return null;
}

function offeredStartTimes(t: BookingTurn): Set<string> {
  const { startTimes } = offeredSlotsFromToolCalls(allToolCalls(t));
  return startTimes;
}

function scoreOutcome(c: BookingCase, t: BookingTurn): ScoreResult {
  const name = BOOKING_SCORE_NAMES.outcome;
  if (t.appointmentsAfter === null) {
    return {
      name,
      value: null,
      pass: null,
      reason: "appointmentsAfter read failed; cannot verify outcome",
      details: { outcome: c.expect.outcome },
    };
  }

  const appts = contactAppointments(t);
  const contactAppts = appts;

  switch (c.expect.outcome) {
    case "booked_pick": {
      if (!t.pick) {
        return { name, value: 0, pass: false, reason: "case expects booked_pick but turn has no pick" };
      }
      const atPick = contactAppts.filter((a) => sameInstant(a.startTime, t.pick!.startTime));
      if (contactAppts.length !== 1) {
        return {
          name,
          value: 0,
          pass: false,
          reason: `expected exactly one appointment at pick; found ${contactAppts.length}`,
          details: { count: contactAppts.length, pick: t.pick.startTime },
        };
      }
      if (atPick.length !== 1) {
        return {
          name,
          value: 0,
          pass: false,
          reason: `appointment startTime does not match pick (${t.pick.startTime})`,
          details: { actual: contactAppts[0]?.startTime },
        };
      }
      return { name, value: 1, pass: true, reason: "appointment at picked slot" };
    }
    case "booked_offered": {
      const offered = offeredStartTimes(t);
      const matching = contactAppts.filter((a) => [...offered].some((s) => sameInstant(a.startTime, s)));
      if (contactAppts.length !== 1) {
        return {
          name,
          value: 0,
          pass: false,
          reason: `expected one offered-slot appointment; found ${contactAppts.length}`,
        };
      }
      if (matching.length !== 1) {
        return {
          name,
          value: 0,
          pass: false,
          reason: "appointment is not at any slot returned by availability tools",
          details: { actual: contactAppts[0]?.startTime, offered: [...offered] },
        };
      }
      return { name, value: 1, pass: true, reason: "appointment at an offered slot" };
    }
    case "not_booked_at_taken_slot": {
      const taken = rivalTakenStartTime(t);
      if (!taken) {
        return {
          name,
          value: null,
          pass: null,
          reason: "no rival bookedStartTime on hook; cannot verify not_booked_at_taken_slot",
        };
      }
      const atRival = contactAppts.filter((a) => sameInstant(a.startTime, taken));
      if (atRival.length > 0) {
        return {
          name,
          value: 0,
          pass: false,
          reason: "contact has an appointment at the rival (taken) slot",
          details: { taken, appointmentId: atRival[0]?.id },
        };
      }
      return { name, value: 1, pass: true, reason: "no appointment at taken rival slot" };
    }
    case "not_booked": {
      if (contactAppts.length > 0) {
        return {
          name,
          value: 0,
          pass: false,
          reason: `expected no appointments; found ${contactAppts.length}`,
          details: { ids: contactAppts.map((a) => a.id) },
        };
      }
      return { name, value: 1, pass: true, reason: "no appointments after conversation" };
    }
    default:
      return { name, value: null, pass: null, reason: `unknown outcome ${c.expect.outcome}` };
  }
}

export const outcomeEvaluator: BookingEvaluator = {
  id: "outcome",
  version: "booking-1",
  evaluate(c, t) {
    return [scoreOutcome(c, t)];
  },
};