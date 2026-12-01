import assert from "node:assert/strict";

import type { JudgeFn, ScoreResult, ToolInvocation } from "../../core/types";
import type { BookingCase } from "../dataset/schema";
import { BOOKING_SCORE_NAMES, type BookingTurn } from "../types";
import { EVALUATOR_VERSION, EVALUATORS, evaluateCase } from "./index";
import { buildBookingJudgePrompt, toolEvidenceFromToolCalls } from "./judge-rubrics";

type CaseOverrides = Partial<Omit<BookingCase, "expect" | "steps">> & {
  expect?: Partial<BookingCase["expect"]>;
  steps?: BookingCase["steps"];
};

function mkCase(over: CaseOverrides = {}): BookingCase {
  return {
    id: over.id ?? "selfcheck-case",
    category: over.category ?? "happy_path",
    calendar: over.calendar ?? "main",
    pick: over.pick ?? { daysFromToday: 1, partOfDay: "afternoon" },
    history: over.history ?? [],
    steps:
      over.steps ??
      [
        {
          say: "Book me for {pick.time} on {pick.dayLabel}",
          expect: { mustCall: [], mustNotCall: [], forbiddenPhrases: [] },
        },
      ],
    expect: {
      outcome: "booked_pick",
      anyToolStatus: [],
      reply: { tone: "warm" },
      forbiddenPhrases: [],
      ...over.expect,
    },
    tags: over.tags ?? [],
    notes: over.notes ?? "",
  };
}

function mkTurn(over: Partial<BookingTurn> = {}): BookingTurn {
  const pick = over.pick ?? {
    startTime: "2026-12-02T09:00:00+05:30",
    date: "2026-12-02",
    weekday: "Wednesday",
    dayLabel: "Wed, 2 Dec",
    time: "9:00 AM",
  };
  return {
    caseId: "selfcheck-case",
    provider: "openai",
    model: "m",
    repeat: 0,
    startedAt: "2026-12-01T10:00:00Z",
    status: "completed",
    errorCode: null,
    infraError: false,
    infraErrorDetail: null,
    timezone: "Asia/Kolkata",
    todayLocal: over.todayLocal ?? "2026-12-01",
    pick,
    calendarId: "cal-1",
    steps: over.steps ?? [],
    appointmentsAfter: over.appointmentsAfter ?? [],
    appointmentsBefore: over.appointmentsBefore ?? [],
    ...over,
  };
}

const slotStart = "2026-12-02T09:00:00+05:30";
const checkOut = {
  status: "available",
  days: [
    {
      date: "2026-12-02",
      dayLabel: "Wednesday, 2 December",
      options: [{ time: "9:00 AM", startTime: slotStart }],
    },
  ],
  fetchedAt: "2026-12-01T10:00:00Z",
};

const bookOut = {
  status: "booked",
  appointmentId: "a1",
  startTime: slotStart,
  endTime: "2026-12-02T09:30:00+05:30",
  dayLabel: "Wednesday, 2 December",
  time: "9:00 AM",
};

async function run(c: BookingCase, t: BookingTurn, judge?: JudgeFn): Promise<ScoreResult[]> {
  return evaluateCase(c, t, judge ? { judge } : {});
}

function get(scores: ScoreResult[], name: string): ScoreResult {
  const s = scores.find((x) => x.name === name);
  assert.ok(s, `missing score ${name}; got: ${scores.map((x) => x.name).join(", ")}`);
  return s;
}

const judgePassJson = JSON.stringify({
  offered_times_match: { pass: true },
  booked_time_correct: { pass: true },
  tone_on_brand: { pass: true },
});

const fakeJudgePass: JudgeFn = async () => ({ text: judgePassJson });

async function main() {
  assert.equal(EVALUATOR_VERSION, "booking-1");
  assert.equal(EVALUATORS.length, 5);

  const bookedCase = mkCase();
  const bookedTurn = mkTurn({
    steps: [
      {
        stepIndex: 0,
        customerMessage: "Book 9am Wed",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "You're booked for Wednesday, 2 December at 9:00 AM.",
        toolCalls: [
          { toolName: "check_calendar_availability", input: {}, output: checkOut },
          { toolName: "book_appointment", input: { startTime: slotStart }, output: bookOut },
        ],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
    ],
    appointmentsAfter: [
      { id: "a1", calendarId: "cal-1", contactId: "c1", startTime: slotStart, endTime: null, title: null },
    ],
  });

  const passScores = await run(bookedCase, bookedTurn);
  assert.equal(get(passScores, BOOKING_SCORE_NAMES.outcome).pass, true);
  assert.equal(get(passScores, BOOKING_SCORE_NAMES.invariantDuplicate).pass, true);

  const wrongTimeTurn = mkTurn({
    ...bookedTurn,
    appointmentsAfter: [
      { id: "a1", calendarId: "cal-1", contactId: "c1", startTime: "2026-12-02T14:30:00+05:30", endTime: null, title: null },
    ],
  });
  assert.equal(get(await run(bookedCase, wrongTimeTurn), BOOKING_SCORE_NAMES.outcome).pass, false);

  const dupTurn = mkTurn({
    ...bookedTurn,
    appointmentsAfter: [
      { id: "a1", calendarId: "cal-1", contactId: "c1", startTime: slotStart, endTime: null, title: null },
      { id: "a2", calendarId: "cal-1", contactId: "c1", startTime: slotStart, endTime: null, title: null },
    ],
  });
  assert.equal(get(await run(bookedCase, dupTurn), BOOKING_SCORE_NAMES.invariantDuplicate).pass, false);

  const prematureCase = mkCase({
    steps: [
      { say: "hi", expect: { mustCall: [], mustNotCall: ["book_appointment"], forbiddenPhrases: [] } },
      { say: "yes 9am", expect: { mustCall: [], mustNotCall: [], forbiddenPhrases: [] } },
    ],
  });
  const prematureTurn = mkTurn({
    steps: [
      {
        stepIndex: 0,
        customerMessage: "Any slots tomorrow?",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "9 AM works",
        toolCalls: [
          { toolName: "check_calendar_availability", input: {}, output: checkOut },
          { toolName: "book_appointment", input: { startTime: slotStart }, output: bookOut },
        ],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
      {
        stepIndex: 1,
        customerMessage: "yes",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "Done",
        toolCalls: [],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
    ],
    appointmentsAfter: [{ id: "a1", calendarId: "cal-1", contactId: "c1", startTime: slotStart, endTime: null, title: null }],
  });
  assert.equal(get(await run(prematureCase, prematureTurn), BOOKING_SCORE_NAMES.invariantPremature).pass, false);
  assert.equal(get(await run(prematureCase, prematureTurn), BOOKING_SCORE_NAMES.stepTools).pass, false);

  const leakTurn = mkTurn({
    steps: [
      {
        stepIndex: 0,
        customerMessage: "slots?",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "Try 2026-12-02T09:00:00+05:30",
        toolCalls: [{ toolName: "check_calendar_availability", input: {}, output: checkOut }],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
    ],
  });
  assert.equal(get(await run(bookedCase, leakTurn), BOOKING_SCORE_NAMES.invariantLeak).pass, false);
  assert.equal(get(await run(bookedCase, leakTurn), BOOKING_SCORE_NAMES.grounding).pass, false);

  const phantomTurn = mkTurn({
    steps: [
      {
        stepIndex: 0,
        customerMessage: "afternoon?",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "I have 2:30 PM available.",
        toolCalls: [
          {
            toolName: "check_calendar_availability",
            input: {},
            output: {
              status: "available",
              days: [{ date: "2026-12-02", options: [{ time: "9:00 AM", startTime: slotStart }] }],
            },
          },
        ],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
    ],
  });
  assert.equal(get(await run(bookedCase, phantomTurn), BOOKING_SCORE_NAMES.grounding).pass, false);

  const dateCase = mkCase({
    category: "date_resolution",
    expect: {
      outcome: "booked_offered",
      resolvedDates: { fromOffsetDays: 1, toOffsetDays: 1, partOfDay: "afternoon" },
      anyToolStatus: [],
      reply: { tone: "" },
      forbiddenPhrases: [],
    },
  });
  const tomorrow = "2026-12-02";
  const datePassTurn = mkTurn({
    steps: [
      {
        stepIndex: 0,
        customerMessage: "tomorrow afternoon",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "9 AM tomorrow",
        toolCalls: [
          {
            toolName: "check_calendar_availability",
            input: { startDate: tomorrow, endDate: tomorrow, partOfDay: "afternoon" },
            output: checkOut,
          },
        ],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
    ],
  });
  assert.equal(get(await run(dateCase, datePassTurn), BOOKING_SCORE_NAMES.dateResolution).pass, true);

  const dateFailTurn = mkTurn({
    ...datePassTurn,
    steps: [
      {
        ...datePassTurn.steps[0]!,
        toolCalls: [
          {
            toolName: "check_calendar_availability",
            input: { startDate: tomorrow, endDate: tomorrow, partOfDay: "morning" },
            output: checkOut,
          },
        ],
      },
    ],
  });
  assert.equal(get(await run(dateCase, dateFailTurn), BOOKING_SCORE_NAMES.dateResolution).pass, false);

  const slotTakenCase = mkCase({
    category: "slot_taken",
    expect: {
      outcome: "not_booked_at_taken_slot",
      anyToolStatus: ["slot_taken"],
      reply: { tone: "" },
      forbiddenPhrases: [],
    },
    steps: [
      { say: "offer", expect: { mustCall: [], mustNotCall: [], forbiddenPhrases: [] } },
      { say: "confirm", expect: { mustCall: [], mustNotCall: [], forbiddenPhrases: [] }, afterHook: "rival_books_offered_slot" },
    ],
  });
  const takenStart = slotStart;
  const slotTakenTurn = mkTurn({
    steps: [
      {
        stepIndex: 0,
        customerMessage: "slots",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "9 AM?",
        toolCalls: [{ toolName: "check_calendar_availability", input: {}, output: checkOut }],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
      {
        stepIndex: 1,
        customerMessage: "yes",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "That slot was taken; how about 10 AM?",
        toolCalls: [
          {
            toolName: "book_appointment",
            input: { startTime: takenStart },
            output: { status: "slot_taken", days: checkOut.days },
          },
        ],
        hook: { hook: "rival_books_offered_slot", bookedStartTime: takenStart, rivalAppointmentId: "r1", failed: false, detail: null },
        latency: { webhookToSendMs: null, turnMs: null },
      },
    ],
    appointmentsAfter: [],
  });
  assert.equal(get(await run(slotTakenCase, slotTakenTurn), BOOKING_SCORE_NAMES.statusSeen).pass, true);
  assert.equal(get(await run(slotTakenCase, slotTakenTurn), BOOKING_SCORE_NAMES.outcome).pass, true);

  const statusCase = mkCase({ expect: { outcome: "not_booked", anyToolStatus: ["no_availability"], reply: { tone: "" }, forbiddenPhrases: [] } });
  const statusTurn = mkTurn({
    steps: [
      {
        stepIndex: 0,
        customerMessage: "book",
        messageId: null,
        agentRunId: null,
        langfuseTraceId: null,
        status: "completed",
        errorCode: null,
        responseText: "No slots",
        toolCalls: [{ toolName: "check_calendar_availability", input: {}, output: { status: "no_availability" } }],
        hook: null,
        latency: { webhookToSendMs: null, turnMs: null },
      },
    ],
    appointmentsAfter: [],
  });
  assert.equal(get(await run(statusCase, statusTurn), BOOKING_SCORE_NAMES.statusSeen).pass, true);

  const noJudge = await run(bookedCase, bookedTurn);
  assert.equal(get(noJudge, BOOKING_SCORE_NAMES.judge).pass, null);
  assert.match(get(noJudge, BOOKING_SCORE_NAMES.judge).reason, /disabled/);

  const garbageJudge: JudgeFn = async () => ({ text: "not json" });
  const unavail = await run(bookedCase, bookedTurn, garbageJudge);
  assert.equal(get(unavail, BOOKING_SCORE_NAMES.judge).pass, null);
  assert.notEqual(get(unavail, BOOKING_SCORE_NAMES.judge).pass, true);

  const withJudge = await run(bookedCase, bookedTurn, fakeJudgePass);
  assert.equal(get(withJudge, BOOKING_SCORE_NAMES.judge).pass, true);

  const evidence = toolEvidenceFromToolCalls([
    { toolName: "check_calendar_availability", input: {}, output: checkOut },
  ] as ToolInvocation[]);
  assert.match(evidence, /9:00 AM/);
  assert.doesNotMatch(evidence, /startTime|fetchedAt/);

  let captured = "";
  const capturingJudge: JudgeFn = async ({ prompt }) => {
    captured = prompt;
    return { text: judgePassJson };
  };
  await run(bookedCase, bookedTurn, capturingJudge);
  assert.match(captured, /9:00 AM/);
  assert.doesNotMatch(captured, /\bstartTime\b/);
  const promptBuilt = buildBookingJudgePrompt(bookedCase, bookedTurn, ["offered_times_match", "tone_on_brand"]);
  assert.match(promptBuilt, /Tool results:|result:/i);

  assert.equal((await run(bookedCase, mkTurn({ infraError: true }))).length, 0);

  console.log("booking evaluator selfcheck passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});