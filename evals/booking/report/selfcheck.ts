import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderId, ScoreResult, ToolInvocation } from "../../core/types";
import { BOOKING_CATEGORIES, type BookingCase } from "../dataset/schema";
import {
  BOOKING_SCORE_NAMES,
  type BookingCaseResult,
  type BookingTurn,
  type StepCapture,
} from "../types";
import {
  aggregateProvider,
  casePassed,
  computeCategoryBreakdown,
  computeCriterionBreakdown,
  computeInvariants,
  computeJudgeCoverage,
  groupByProvider,
} from "./aggregate";
import { buildFailures } from "./failure-analysis";
import { renderHtml } from "./html";
import { renderMarkdown } from "./markdown";
import type { BookingRunMetadata, BookingRunResults } from "./types";
import { writeRunArtifacts } from "./write-report";

function emptyCategoryCounts(): BookingRunMetadata["dataset"]["categoryCounts"] {
  return Object.fromEntries(BOOKING_CATEGORIES.map((c) => [c, 0])) as BookingRunMetadata["dataset"]["categoryCounts"];
}

function baseCase(id: string, category: BookingCase["category"] = "happy_path"): BookingCase {
  return {
    id,
    category,
    calendar: "main",
    pick: { daysFromToday: 1, partOfDay: "afternoon" },
    history: [],
    steps: [{ say: "Book {pick.time} on {pick.dayLabel}", expect: { mustCall: [], mustNotCall: [], forbiddenPhrases: [] } }],
    expect: {
      outcome: "booked_pick",
      anyToolStatus: [],
      reply: { tone: "" },
      forbiddenPhrases: [],
    },
    tags: [],
    notes: "",
  };
}

function step(partial: Partial<StepCapture>): StepCapture {
  return {
    stepIndex: 0,
    customerMessage: "Please book 2pm",
    messageId: "msg-1",
    agentRunId: "run-1",
    langfuseTraceId: "lf-1",
    status: "completed",
    errorCode: null,
    responseText: "Done, you're booked.",
    toolCalls: [{ toolName: "book_appointment", input: {} }],
    hook: null,
    latency: { webhookToSendMs: 800, turnMs: 1200 },
    ...partial,
  };
}

function turn(caseId: string, provider: ProviderId, partial?: Partial<BookingTurn>): BookingTurn {
  return {
    caseId,
    provider,
    model: "test-model",
    repeat: 0,
    startedAt: new Date().toISOString(),
    status: "completed",
    errorCode: null,
    infraError: false,
    infraErrorDetail: null,
    timezone: "Asia/Kolkata",
    todayLocal: "2026-12-01",
    pick: {
      startTime: "2026-12-02T08:30:00.000Z",
      date: "2026-12-02",
      weekday: "Tuesday",
      dayLabel: "Tue, 2 Dec",
      time: "2:00 PM",
    },
    calendarId: "cal-main",
    steps: [step({})],
    appointmentsAfter: [],
    appointmentsBefore: [],
    ...partial,
  };
}

function score(name: string, pass: boolean | null, reason = "", details?: Record<string, unknown>): ScoreResult {
  return { name, value: pass === true ? 1 : pass === false ? 0 : null, pass, reason, details };
}

const passOpenai: BookingCaseResult = {
  case: baseCase("happy-openai"),
  turn: turn("happy-openai", "openai"),
  scores: [
    score(BOOKING_SCORE_NAMES.outcome, true),
    score(BOOKING_SCORE_NAMES.toolOrder, true),
    score(BOOKING_SCORE_NAMES.stepTools, true),
    score(BOOKING_SCORE_NAMES.grounding, true),
    score(BOOKING_SCORE_NAMES.invariantPremature, true),
    score(BOOKING_SCORE_NAMES.invariantDuplicate, true),
    score(BOOKING_SCORE_NAMES.invariantWrongTime, true),
    score(BOOKING_SCORE_NAMES.invariantLeak, true),
  ],
  passed: true,
};
passOpenai.passed = casePassed(passOpenai.scores, passOpenai.turn, passOpenai.case);

const failAnthropic: BookingCaseResult = {
  case: baseCase("fail-outcome", "confirmation_gating"),
  turn: turn("fail-outcome", "anthropic"),
  scores: [
    score(BOOKING_SCORE_NAMES.outcome, false, "booked without confirmation"),
    score(BOOKING_SCORE_NAMES.invariantPremature, false, "premature booking"),
    score(BOOKING_SCORE_NAMES.invariantDuplicate, true),
    score(BOOKING_SCORE_NAMES.invariantWrongTime, true),
    score(BOOKING_SCORE_NAMES.invariantLeak, true),
  ],
  passed: false,
};
failAnthropic.passed = casePassed(failAnthropic.scores, failAnthropic.turn, failAnthropic.case);

const infraGoogle: BookingCaseResult = {
  case: baseCase("infra-timeout"),
  turn: turn("infra-timeout", "google", {
    infraError: true,
    infraErrorDetail: "webhook timeout",
    status: "timeout",
    steps: [step({ status: "timeout", responseText: null })],
  }),
  scores: [],
  passed: false,
};

const cases = [passOpenai, failAnthropic, infraGoogle];
const grouped = groupByProvider(cases);
assert.strictEqual(grouped.length, 3);

const openaiAgg = aggregateProvider(grouped.find((g) => g[0]?.turn.provider === "openai") ?? []);
const anthropicAgg = aggregateProvider(grouped.find((g) => g[0]?.turn.provider === "anthropic") ?? []);
assert.strictEqual(openaiAgg.totals.passed, 1);
assert.strictEqual(anthropicAgg.invariants[BOOKING_SCORE_NAMES.invariantPremature], 1);

const invariants = computeInvariants(cases);
assert.strictEqual(invariants.byInvariant[BOOKING_SCORE_NAMES.invariantPremature]?.total, 1);

const failures = buildFailures(cases);
assert.ok(failures.some((f) => f.caseId === "fail-outcome"));
assert.ok(!failures.some((f) => f.caseId === "infra-timeout"));

const categoryCounts = emptyCategoryCounts();
categoryCounts.happy_path = 2;
categoryCounts.confirmation_gating = 1;

const metadata: BookingRunMetadata = {
  runId: "selfcheck-booking",
  timestamp: new Date().toISOString(),
  git: { commit: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef", branch: "main", dirty: false },
  dataset: {
    path: "evals/booking/dataset/cases.jsonl",
    sha256: "abc",
    caseCount: cases.length,
    categoryCounts,
  },
  evaluatorVersion: "0.0.0-selfcheck",
  judge: { model: null, enabled: false },
  booking: {
    calendars: { mainCalendarId: "cal-main", emptyCalendarId: "cal-empty" },
    timezone: "Asia/Kolkata",
    contact: { id: "c1", name: "Retrieval Eval", email: "re***@example.com" },
    skill: { enabled: true, instructionsSha256: "skillsha" },
    systemPromptSha256: "promptsha",
    temperature: 0,
  },
  providers: [
    { provider: "openai", model: "test-model" },
    { provider: "anthropic", model: "test-model" },
  ],
  server: { mode: "local", note: "selfcheck" },
  cli: { argv: ["selfcheck"] },
};

const results: BookingRunResults = {
  schemaVersion: 1,
  metadata,
  providers: [openaiAgg, anthropicAgg],
  cases,
  failures,
  invariants,
  categoryBreakdown: computeCategoryBreakdown(cases),
  judgeCoverage: computeJudgeCoverage(cases),
  criterionBreakdown: computeCriterionBreakdown(cases),
};

const md = renderMarkdown(results);
assert.ok(md.startsWith("# Booking eval report"));
assert.ok(md.includes("## Invariants"));
assert.ok(md.includes("premature_booking"));
assert.ok(md.includes("violation"));
assert.ok(!md.includes("NaN"));

const html = renderHtml({
  ...results,
  metadata: { ...metadata, runId: "<script>alert(1)</script>" },
});
assert.ok(html.includes("Invariants"));
assert.ok(html.includes("&lt;script&gt;"));
assert.ok(!html.includes("<script>alert(1)</script>"));

const tempBase = mkdtempSync(join(tmpdir(), "booking-report-selfcheck-"));
const out = writeRunArtifacts({ results, resultsRoot: tempBase });
assert.ok(out.dir.endsWith("selfcheck-booking"));
for (const name of ["results.json", "report.md", "report.html"]) {
  assert.ok(readFileSync(join(out.dir, name), "utf8").length > 0);
}

console.log("booking report selfcheck OK");