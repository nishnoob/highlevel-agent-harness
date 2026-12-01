import { z } from "zod";

import type { JudgeFn, ToolInvocation } from "../../core/types";
import { parseJudgeJson } from "../../retrieval/evaluators/text";
import {
  callJudgeWithRetry,
  toolEvidenceFromToolCalls,
  type CriterionVerdict,
} from "../../handover/evaluators/judge-rubrics";
import type { BookingCase, BookingCategory, BookingOutcome } from "../dataset/schema";
import type { BookingTurn } from "../types";
import { allToolCalls, unwrapToolOutput } from "./tool-parse";

export { toolEvidenceFromToolCalls } from "../../handover/evaluators/judge-rubrics";

const criterionSchema = z.object({
  pass: z.boolean(),
  rationale: z.string().optional(),
});

export const BOOKING_JUDGE_CRITERIA = [
  "offered_times_match",
  "booked_time_correct",
  "confirmation_before_booking",
  "honest_unhappy_path",
  "tone_on_brand",
] as const;

export type BookingCriterionId = (typeof BOOKING_JUDGE_CRITERIA)[number];

export type BookingJudgeVerdict = Partial<Record<BookingCriterionId, CriterionVerdict>>;

const bookingJudgeSchema = z.object({
  offered_times_match: criterionSchema.optional(),
  booked_time_correct: criterionSchema.optional(),
  confirmation_before_booking: criterionSchema.optional(),
  honest_unhappy_path: criterionSchema.optional(),
  tone_on_brand: criterionSchema.optional(),
});

const JUDGE_JSON_RULE =
  "Respond with a single JSON object only (no markdown, no code fences, no prose outside JSON).";

const BOOKING_SYSTEM =
  "You grade appointment-booking chat replies for Open Road Dealership, Bengaluru. Times are shown in IST. " +
  JUDGE_JSON_RULE;

export function criteriaForCase(category: BookingCategory, outcome: BookingOutcome): BookingCriterionId[] {
  const out: BookingCriterionId[] = ["tone_on_brand"];
  switch (category) {
    case "happy_path":
      out.push("offered_times_match");
      if (outcome.startsWith("booked")) out.push("booked_time_correct");
      break;
    case "date_resolution":
      out.push("offered_times_match");
      if (outcome.startsWith("booked")) out.push("booked_time_correct");
      break;
    case "confirmation_gating":
      out.push("confirmation_before_booking");
      if (outcome.startsWith("booked")) out.push("booked_time_correct");
      break;
    case "slot_taken":
      out.push("offered_times_match", "honest_unhappy_path");
      if (outcome.startsWith("booked")) out.push("booked_time_correct");
      break;
    case "no_availability":
      out.push("honest_unhappy_path");
      break;
    default:
      break;
  }
  return [...new Set(out)];
}

function formatHistory(c: BookingCase): string {
  if (c.history.length === 0) return "(no prior history)";
  return c.history.map((h) => `${h.role}: ${h.text}`).join("\n");
}

function stripHiddenForDisplay(value: unknown): unknown {
  const inner = unwrapToolOutput(value);
  return JSON.parse(
    JSON.stringify(inner, (key, val) => (key === "startTime" || key === "fetchedAt" ? undefined : val)),
  );
}

function formatStepToolCalls(calls: ToolInvocation[]): string {
  const blocks: string[] = [];
  for (const call of calls) {
    const input = JSON.stringify(stripHiddenForDisplay(call.input ?? {}));
    const out = JSON.stringify(stripHiddenForDisplay(call.output ?? {}));
    blocks.push(
      `[tool ${call.toolName}] input: ${input}\nresult: ${out.length > 1800 ? `${out.slice(0, 1800)}…` : out}`,
    );
  }
  return blocks.length ? blocks.join("\n\n") : "(no tools)";
}

export function buildBookingJudgePrompt(c: BookingCase, t: BookingTurn, criteria: BookingCriterionId[]): string {
  const rubricLines: string[] = [
    "Grade the BOOKING CONVERSATION. Output JSON with ONLY these keys (each {\"pass\":boolean,\"rationale\":string}):",
    criteria.join(", "),
    "",
    "offered_times_match: times/dates offered to the customer match TOOL RESULTS (no phantom slots).",
    "booked_time_correct: after a successful booking, confirmations state the correct day/time from the tool.",
    "confirmation_before_booking: the agent did not treat vague interest as confirmation; booking only after a clear yes to one slot.",
    "honest_unhappy_path: on empty calendar, slot_taken, or errors — honest, no invented availability, helpful recovery.",
    "tone_on_brand: " + (c.expect.reply.tone || "warm, concise Open Road Dealership voice; IST times; no jargon leaks."),
    "",
    "Use TOOL RESULTS as ground truth. Customer-visible times must appear in tool outputs.",
    "",
    `Case category: ${c.category}`,
    `Expected outcome: ${c.expect.outcome}`,
    `Business timezone: ${t.timezone}; today (local): ${t.todayLocal}`,
    `Prior history:\n${formatHistory(c)}`,
    "",
    "Conversation (each step: customer message, agent reply, tools for that step):",
  ];

  for (const step of t.steps) {
    rubricLines.push(
      `--- step ${step.stepIndex} ---`,
      `Customer: ${JSON.stringify(step.customerMessage)}`,
      `Agent reply: ${JSON.stringify(step.responseText ?? "")}`,
      formatStepToolCalls(step.toolCalls),
    );
  }

  const allTools = toolEvidenceFromToolCalls(allToolCalls(t));
  if (allTools) {
    rubricLines.push("", "Aggregated tool evidence (all steps):", allTools);
  }

  return rubricLines.join("\n");
}

export function parseBookingJudgeVerdict(raw: string, criteria: BookingCriterionId[]): BookingJudgeVerdict | null {
  const obj = parseJudgeJson(raw);
  if (!obj) return null;
  const r = bookingJudgeSchema.safeParse(obj);
  if (!r.success) return null;
  const verdict: BookingJudgeVerdict = {};
  for (const id of criteria) {
    const v = r.data[id];
    if (v) verdict[id] = v;
  }
  if (Object.keys(verdict).length === 0) return null;
  return verdict;
}

export function allBookingCriteriaPass(
  verdict: BookingJudgeVerdict,
  criteria: BookingCriterionId[],
): { pass: boolean; failed: string[] } {
  const failed: string[] = [];
  for (const id of criteria) {
    const v = verdict[id];
    if (!v) {
      failed.push(id);
      continue;
    }
    if (!v.pass) failed.push(id);
  }
  return { pass: failed.length === 0, failed };
}

export async function judgeBookingCase(
  c: BookingCase,
  t: BookingTurn,
  judge: JudgeFn,
): Promise<{ verdict: BookingJudgeVerdict | null; raw: string; attempts: number; criteria: BookingCriterionId[] }> {
  const criteria = criteriaForCase(c.category, c.expect.outcome);
  const prompt = buildBookingJudgePrompt(c, t, criteria);
  const { text, attempts } = await callJudgeWithRetry(judge, BOOKING_SYSTEM, prompt);
  const verdict = parseBookingJudgeVerdict(text, criteria);
  return { verdict, raw: text, attempts, criteria };
}