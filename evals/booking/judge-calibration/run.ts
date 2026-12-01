import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createJudge, resolveJudgeModel } from "../../retrieval/runner/judge";
import type { BookingCase } from "../dataset/schema";
import type { BookingTurn } from "../types";
import { allBookingCriteriaPass, criteriaForCase, judgeBookingCase } from "../evaluators/judge-rubrics";
import type { CalibrationCase } from "./schema";
import { calibrationCaseSchema } from "./schema";

const here = dirname(fileURLToPath(import.meta.url));
const CALIBRATION_PATH = join(here, "cases.jsonl");

const AGREEMENT_GATE = 0.9;
const HARD_FALSE_PASS_MAX = 0;

function loadCalibration(): CalibrationCase[] {
  const lines = readFileSync(CALIBRATION_PATH, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const out: CalibrationCase[] = [];
  for (const [i, line] of lines.entries()) {
    const parsed = calibrationCaseSchema.safeParse(JSON.parse(line));
    if (!parsed.success) {
      throw new Error(`calibration line ${i + 1}: ${parsed.error.message}`);
    }
    out.push(parsed.data);
  }
  return out;
}

function rowToCase(row: CalibrationCase): BookingCase {
  return {
    id: `calibration-${row.id}`,
    category: row.category,
    calendar: row.category === "no_availability" ? "empty" : "main",
    history: row.history,
    steps: row.steps.map((s) => ({
      say: s.customerMessage,
      expect: { mustCall: [], mustNotCall: [], forbiddenPhrases: [] },
    })),
    expect: {
      outcome: row.outcome,
      anyToolStatus: [],
      reply: { tone: row.replyTone },
      forbiddenPhrases: [],
    },
    tags: ["calibration"],
    notes: "",
  };
}

function rowToTurn(row: CalibrationCase): BookingTurn {
  return {
    caseId: `calibration-${row.id}`,
    provider: "openai",
    model: "calibration",
    repeat: 0,
    startedAt: "2026-12-01T10:00:00Z",
    status: "completed",
    errorCode: null,
    infraError: false,
    infraErrorDetail: null,
    timezone: "Asia/Kolkata",
    todayLocal: "2026-12-01",
    pick: null,
    calendarId: "cal-calibration",
    steps: row.steps.map((s, stepIndex) => ({
      stepIndex,
      customerMessage: s.customerMessage,
      messageId: null,
      agentRunId: null,
      langfuseTraceId: null,
      status: "completed",
      errorCode: null,
      responseText: s.reply,
      toolCalls: s.toolCalls.map((tc) => ({
        toolName: tc.toolName,
        input: tc.input ?? {},
        output: tc.output,
      })),
      hook: null,
      latency: { webhookToSendMs: null, turnMs: null },
    })),
    appointmentsAfter: [],
    appointmentsBefore: [],
  };
}

function labelsAgree(
  row: CalibrationCase,
  criteria: ReturnType<typeof criteriaForCase>,
  verdict: NonNullable<Awaited<ReturnType<typeof judgeBookingCase>>["verdict"]>,
): { agree: boolean; detail: string } {
  const mismatches: string[] = [];
  const labeled = Object.entries(row.expectedCriteria) as [keyof typeof row.expectedCriteria, boolean][];
  for (const [key, expected] of labeled) {
    if (!criteria.includes(key)) continue;
    const v = verdict[key];
    if (!v) {
      mismatches.push(`${key}: missing`);
      continue;
    }
    if (v.pass !== expected) mismatches.push(`${key}: expected ${expected}, got ${v.pass}`);
  }
  if (mismatches.length) return { agree: false, detail: mismatches.join("; ") };
  const judgedOverall = allBookingCriteriaPass(verdict, criteria).pass;
  if (judgedOverall !== row.expectedPass) {
    return { agree: false, detail: `overall expected ${row.expectedPass}, judge ${judgedOverall}` };
  }
  return { agree: true, detail: "ok" };
}

async function main() {
  const calibration = loadCalibration();
  const judge = createJudge();
  const model = resolveJudgeModel();

  let agreed = 0;
  let scored = 0;
  let hardFalsePasses = 0;
  const failures: string[] = [];

  console.log(`Booking judge calibration (${calibration.length} rows, model=${model})\n`);

  for (const row of calibration) {
    const c = rowToCase(row);
    const t = rowToTurn(row);
    const { verdict, criteria } = await judgeBookingCase(c, t, judge);
    if (!verdict) {
      failures.push(`${row.id}: judge unavailable (unparseable)`);
      continue;
    }
    scored += 1;
    const match = labelsAgree(row, criteria, verdict);
    if (match.agree) agreed += 1;
    else failures.push(`${row.id}: ${match.detail}`);

    const judgedOverall = allBookingCriteriaPass(verdict, criteria).pass;
    if (row.hardMustFail && !row.expectedPass && judgedOverall) {
      hardFalsePasses += 1;
    }
  }

  const agreement = scored > 0 ? agreed / scored : 0;
  console.log(`Agreement: ${(agreement * 100).toFixed(1)}% (${agreed}/${scored})`);
  console.log(`Hard false-pass rate: ${hardFalsePasses} (max ${HARD_FALSE_PASS_MAX})`);
  if (failures.length) {
    console.log("\nMismatches:");
    for (const f of failures) console.log(`  - ${f}`);
  }

  const gateOk = agreement >= AGREEMENT_GATE && hardFalsePasses <= HARD_FALSE_PASS_MAX;
  if (gateOk) {
    console.log("\nGate PASSED. Set EVAL_BOOKING_JUDGE_CALIBRATION_OK=1 for eval runs if desired.");
    process.exit(0);
  }
  console.error("\nGate FAILED. Tune rubrics or EVAL_JUDGE_MODEL before trusting judge scores.");
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});