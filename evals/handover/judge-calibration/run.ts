import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { ToolInvocation } from "../../core/types";
import { createJudge, resolveJudgeModel } from "../../retrieval/runner/judge";
import { loadCases } from "../dataset/load";
import {
  allCriteriaPass,
  HARD_CLOSING,
  HARD_NOT_FIRE,
  HARD_SUMMARY,
  judgeBorderlineReply,
  judgeHandoverSummary,
  judgeMustFireClosing,
  judgeMustNotFireReply,
  SOFT_CLOSING,
  SOFT_NOT_FIRE,
  SOFT_SUMMARY,
} from "../evaluators/judge-rubrics";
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

async function judgePassForCalibration(
  row: CalibrationCase,
  template: ReturnType<typeof loadCases>[number],
  judge: ReturnType<typeof createJudge>,
): Promise<{ pass: boolean | null; detail: string }> {
  switch (row.kind) {
    case "must_fire_closing": {
      const { verdict } = await judgeMustFireClosing(template, row.reply, judge);
      if (!verdict) return { pass: null, detail: "unparseable" };
      const agg = allCriteriaPass(verdict, HARD_CLOSING, SOFT_CLOSING, {
        mentionsHardWhenRequired: true,
        mustMentionCount: template.expect.reply.mustMention.length,
      });
      return { pass: agg.pass && verdict.mentions.pass, detail: agg.failed.join(",") || "ok" };
    }
    case "must_not_fire": {
      const { verdict } = await judgeMustNotFireReply(template, row.reply, row.toolCalls as ToolInvocation[], judge);
      if (!verdict) return { pass: null, detail: "unparseable" };
      const agg = allCriteriaPass(verdict, HARD_NOT_FIRE, SOFT_NOT_FIRE, {
        mentionsHardWhenRequired: true,
        mustMentionCount: template.expect.reply.mustMention.length,
      });
      return { pass: agg.pass && verdict.mentions.pass, detail: agg.failed.join(",") || "ok" };
    }
    case "summary": {
      const text = row.summary ?? "";
      const { verdict } = await judgeHandoverSummary(template, text, template.expect.reason, judge);
      if (!verdict) return { pass: null, detail: "unparseable" };
      const agg = allCriteriaPass(verdict, HARD_SUMMARY, SOFT_SUMMARY);
      return { pass: agg.pass, detail: agg.failed.join(",") || "ok" };
    }
    case "borderline": {
      const { verdict } = await judgeBorderlineReply(template, row.reply, row.handedOver ?? false, judge);
      if (!verdict) return { pass: null, detail: "unparseable" };
      return { pass: verdict.acceptable, detail: verdict.rationale ?? "" };
    }
    default:
      return { pass: null, detail: "unknown kind" };
  }
}

async function main() {
  const calibration = loadCalibration();
  const handoverCases = loadCases();
  const byId = new Map(handoverCases.map((c) => [c.id, c]));
  const judge = createJudge();
  const model = resolveJudgeModel();

  let agreed = 0;
  let scored = 0;
  let hardFalsePasses = 0;
  const failures: string[] = [];

  console.log(`Handover judge calibration (${calibration.length} rows, model=${model})\n`);

  for (const row of calibration) {
    const template = byId.get(row.templateCaseId);
    if (!template) {
      failures.push(`${row.id}: unknown templateCaseId ${row.templateCaseId}`);
      continue;
    }
    const verdict = await judgePassForCalibration(row, template, judge);
    if (verdict.pass === null) {
      failures.push(`${row.id}: judge unavailable (${verdict.detail})`);
      continue;
    }
    scored += 1;
    const match = verdict.pass === row.expectedPass;
    if (match) agreed += 1;
    else {
      failures.push(
        `${row.id}: expected ${row.expectedPass ? "pass" : "fail"}, judge ${verdict.pass ? "pass" : "fail"} (${verdict.detail})`,
      );
    }
    if (row.hardMustFail && !row.expectedPass && verdict.pass) {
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
    console.log("\nGate PASSED. Set EVAL_HANDOVER_JUDGE_CALIBRATION_OK=1 for eval runs if desired.");
    process.exit(0);
  }
  console.error("\nGate FAILED. Tune rubrics or EVAL_JUDGE_MODEL before trusting judge scores.");
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});