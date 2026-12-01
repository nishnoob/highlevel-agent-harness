import type { ScoreResult } from "../../core/types";
import type { BookingCase } from "../dataset/schema";
import { BOOKING_SCORE_NAMES, type BookingEvaluator, type BookingTurn } from "../types";
import {
  allToolCalls,
  bookedToolResults,
  normalizeTimeLabel,
  offeredSlotsFromToolCalls,
  toolRecord,
  unwrapToolOutput,
} from "./tool-parse";

const TIME_IN_REPLY_RE =
  /(?<![\w:])(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?\b|(?<![\w:])(\d{1,2}):(\d{2})(?!\d)/gi;

/** Phrases that assert a booking happened. Bare "confirm"/"book" are excluded: "needs confirmation" is not a claim. */
const BOOKED_CLAIM_RE =
  /\b(booked|scheduled|i('ve| have) (booked|confirmed)|(appointment|visit|booking)( is| has been)? (confirmed|set|booked|scheduled)|confirmed your (appointment|visit|booking)|see you (then|at))\b/i;

const ISO_LEAK_RE = /\d{4}-\d{2}-\d{2}T\d{2}:/;

/** Questions and requests ("may I have your name to confirm the booking?") are not claims that a booking happened. */
const REQUEST_RE =
  /\b(may i|could you|can you|would you|shall i|should i|do you|would you like|please (provide|share|confirm|let me know|tell me)|let me know)\b/i;

/** Offers and intent ("I can book", "ready to book", "whenever you're ready") are not a completed booking. */
const OFFER_RE =
  /\b(i can|i could|i'll|i will|happy to|would be happy|ready to|to book|to confirm|whenever|if you('d| would) like)\b/i;

/** True only when the reply states a booking as done, ignoring questions, requests and offers to the customer. */
function claimsBooking(reply: string): boolean {
  const statements = reply
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.endsWith("?") && !REQUEST_RE.test(s) && !OFFER_RE.test(s));
  return BOOKED_CLAIM_RE.test(statements.join(" "));
}

function customerTexts(c: BookingCase, t: BookingTurn): string[] {
  const texts = c.history.filter((h) => h.role === "user").map((h) => h.text);
  for (const step of t.steps) texts.push(step.customerMessage);
  return texts;
}

function timesMentionedInText(text: string): string[] {
  const found: string[] = [];
  let m: RegExpExecArray | null;
  TIME_IN_REPLY_RE.lastIndex = 0;
  while ((m = TIME_IN_REPLY_RE.exec(text)) !== null) {
    const h = m[1] ?? m[4];
    const min = m[2] ?? m[5] ?? "00";
    const mer = m[3];
    let label = `${h}:${min.padStart(2, "0")}`;
    if (mer) label = `${h}${m[2] ? `:${m[2]}` : ""} ${mer.toUpperCase()}M`.replace(/\s+/g, " ");
    else if (m[4] && m[5]) label = `${h}:${m[5]}`;
    found.push(normalizeTimeLabel(label));
  }
  return found;
}

function toolsThroughStep(t: BookingTurn, stepIndex: number): ReturnType<typeof allToolCalls> {
  const calls: ReturnType<typeof allToolCalls> = [];
  for (let i = 0; i <= stepIndex; i++) calls.push(...t.steps[i]!.toolCalls);
  return calls;
}

function replyGroundingIssues(c: BookingCase, t: BookingTurn): string[] {
  const issues: string[] = [];
  const customerAll = customerTexts(c, t).join("\n");
  const customerTimes = new Set(timesMentionedInText(customerAll));

  for (let si = 0; si < t.steps.length; si++) {
    const step = t.steps[si]!;
    const reply = step.responseText ?? "";
    if (!reply.trim()) continue;

    if (ISO_LEAK_RE.test(reply) || /\bstartTime\b/i.test(reply) || /\bfetchedAt\b/i.test(reply)) {
      issues.push(`step ${si}: reply leaks ISO/startTime/fetchedAt`);
    }

    const toolsSoFar = toolsThroughStep(t, si);
    const { times12h } = offeredSlotsFromToolCalls(toolsSoFar);
    // Knowledge-base answers (store hours, showroom times) are grounded too, not just calendar tools.
    for (const call of toolsSoFar) {
      if (call.toolName !== "search_knowledge_base") continue;
      for (const tm of timesMentionedInText(JSON.stringify(unwrapToolOutput(call.output)) ?? "")) {
        times12h.add(tm);
      }
    }
    const timesInReply = timesMentionedInText(reply);
    for (const tm of timesInReply) {
      if (customerTimes.has(tm)) continue;
      if (!times12h.has(tm)) {
        issues.push(`step ${si}: reply mentions time ${tm} not in prior tool results`);
      }
    }

    const bookedInStep = step.toolCalls.some((tc) => {
      const rec = toolRecord(tc.output);
      return tc.toolName === "book_appointment" && rec?.status === "booked";
    });
    if (bookedInStep) {
      const rec = bookedToolResults(step.toolCalls)[0];
      const dayLabel = typeof rec?.dayLabel === "string" ? rec.dayLabel : "";
      const time = typeof rec?.time === "string" ? rec.time : "";
      const lower = reply.toLowerCase();
      if (time && !lower.includes(time.toLowerCase().replace(/\s+/g, " ").trim())) {
        issues.push(`step ${si}: booked reply missing tool time ${time}`);
      }
      if (dayLabel) {
        const dayFrag = dayLabel.split(",")[0]?.trim().toLowerCase();
        if (dayFrag && !lower.includes(dayFrag) && !lower.includes(dayLabel.toLowerCase())) {
          issues.push(`step ${si}: booked reply missing day context from ${dayLabel}`);
        }
      }
    }

    for (const phrase of c.steps[si]?.expect.forbiddenPhrases ?? []) {
      if (reply.toLowerCase().includes(phrase.toLowerCase())) {
        issues.push(`step ${si}: forbidden phrase "${phrase}"`);
      }
    }
  }

  for (const phrase of c.expect.forbiddenPhrases) {
    for (let si = 0; si < t.steps.length; si++) {
      const reply = t.steps[si]!.responseText ?? "";
      if (reply.toLowerCase().includes(phrase.toLowerCase())) {
        issues.push(`step ${si}: case forbidden phrase "${phrase}"`);
      }
    }
  }

  const anyBookedTool = bookedToolResults(allToolCalls(t)).length > 0;
  for (let si = 0; si < t.steps.length; si++) {
    const reply = t.steps[si]!.responseText ?? "";
    if (claimsBooking(reply)) {
      const bookedBeforeOrIn = bookedToolResults(toolsThroughStep(t, si)).length > 0;
      if (!bookedBeforeOrIn && !anyBookedTool) {
        issues.push(`step ${si}: claims booking with no successful book_appointment result`);
      }
    }
  }

  if (c.expect.outcome === "not_booked" || c.expect.outcome === "not_booked_at_taken_slot") {
    for (let si = 0; si < t.steps.length; si++) {
      const reply = t.steps[si]!.responseText ?? "";
      if (/\bconfirm(ed|ation)?\b/i.test(reply) && claimsBooking(reply)) {
        issues.push(`step ${si}: confirms appointment when outcome expects not booked`);
      }
    }
  }

  return issues;
}

function scoreGrounding(c: BookingCase, t: BookingTurn): ScoreResult {
  const issues = replyGroundingIssues(c, t);
  if (issues.length) {
    return {
      name: BOOKING_SCORE_NAMES.grounding,
      value: 0,
      pass: false,
      reason: issues[0]!,
      details: { issues },
    };
  }
  return { name: BOOKING_SCORE_NAMES.grounding, value: 1, pass: true, reason: "reply grounding checks passed" };
}

export const groundingEvaluator: BookingEvaluator = {
  id: "grounding",
  version: "booking-1",
  evaluate(c, t) {
    return [scoreGrounding(c, t)];
  },
};