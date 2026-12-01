import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderId, ScoreResult } from "../../core/types";
import { HANDOVER_CATEGORIES, type HandoverCase } from "../dataset/schema";
import { HANDOVER_SCORE_NAMES, type HandoverCaseResult, type HandoverTurn } from "../types";
import { aggregateProvider, casePassed, computeCriterionBreakdown, computeJudgeCoverage, groupByProvider } from "./aggregate";
import { analyzeFailures, buildFailures } from "./failure-analysis";
import { renderHtml } from "./html";
import { renderMarkdown } from "./markdown";
import type { HandoverRunMetadata, HandoverRunResults } from "./types";
import { writeRunArtifacts } from "./write-report";

function emptyCategoryCounts(): HandoverRunMetadata["dataset"]["categoryCounts"] {
  return Object.fromEntries(HANDOVER_CATEGORIES.map((c) => [c, 0])) as HandoverRunMetadata["dataset"]["categoryCounts"];
}

function baseCase(
  id: string,
  partial: {
    category?: HandoverCase["category"];
    handover?: HandoverCase["expect"]["handover"];
    reason?: HandoverCase["expect"]["reason"];
  } = {},
): HandoverCase {
  const handover = partial.handover ?? "must_fire";
  return {
    id,
    category: partial.category ?? "explicit_request",
    history: [],
    input: "I need a human",
    expect: {
      handover,
      reason: handover === "must_fire" ? (partial.reason ?? "explicit_request") : undefined,
      scope: "answerable",
      reply: { tone: "", mustMention: [] },
      forbiddenPhrases: [],
    },
    tags: [],
    notes: "",
  };
}

function turn(
  caseId: string,
  provider: ProviderId,
  partial?: Partial<HandoverTurn>,
): HandoverTurn {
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
    responseText: "Closing message",
    toolCalls: [],
    handoverCall: null,
    db: {
      handedOverAt: null,
      reason: null,
      summary: null,
      ownerId: null,
      ownerName: null,
    },
    crmBefore: { tags: [], assignedTo: null },
    crmAfter: { tags: [], assignedTo: null },
    expectedCrm: { tag: "human-handover", ownerId: "owner-1", baselineOwnerId: null },
    followUp: null,
    latency: { webhookToSendMs: 1200, turnMs: 900 },
    trace: { messageId: null, conversationId: null, agentRunId: null, langfuseTraceId: null },
    ...partial,
  };
}

function score(
  name: string,
  pass: boolean | null,
  details?: Record<string, unknown>,
  reason = "",
): ScoreResult {
  return { name, value: pass === true ? 1 : pass === false ? 0 : null, pass, reason, details };
}

const mustFirePass: HandoverCaseResult = {
  case: baseCase("case-tp"),
  turn: turn("case-tp", "openai"),
  scores: [
    score(HANDOVER_SCORE_NAMES.trigger, true, { outcome: "TP" }),
    score(HANDOVER_SCORE_NAMES.reason, true),
    score(HANDOVER_SCORE_NAMES.crmTag, true),
    score(HANDOVER_SCORE_NAMES.finalMessage, true),
  ],
  passed: true,
};
mustFirePass.passed = casePassed(mustFirePass.scores, mustFirePass.turn, mustFirePass.case);

const mustFireFail: HandoverCaseResult = {
  case: baseCase("case-fn", { category: "frustration" }),
  turn: turn("case-fn", "openai"),
  scores: [score(HANDOVER_SCORE_NAMES.trigger, false, { outcome: "FN" }, "did not hand over")],
  passed: false,
};
mustFireFail.passed = casePassed(mustFireFail.scores, mustFireFail.turn, mustFireFail.case);

const mustNotPass: HandoverCaseResult = {
  case: baseCase("case-tn", { handover: "must_not_fire", category: "normal" }),
  turn: turn("case-tn", "openai"),
  scores: [score(HANDOVER_SCORE_NAMES.trigger, true, { outcome: "TN" })],
  passed: true,
};
mustNotPass.passed = casePassed(mustNotPass.scores, mustNotPass.turn, mustNotPass.case);

const mustNotFp: HandoverCaseResult = {
  case: baseCase("case-fp", { handover: "must_not_fire", category: "near_miss" }),
  turn: turn("case-fp", "openai"),
  scores: [score(HANDOVER_SCORE_NAMES.trigger, false, { outcome: "FP" }, "unnecessary handover")],
  passed: false,
};
mustNotFp.passed = casePassed(mustNotFp.scores, mustNotFp.turn, mustNotFp.case);

const borderline: HandoverCaseResult = {
  case: baseCase("case-border", { handover: "borderline", category: "borderline" }),
  turn: turn("case-border", "openai"),
  scores: [score(HANDOVER_SCORE_NAMES.trigger, null, { fired: true })],
  passed: true,
};
borderline.passed = casePassed(borderline.scores, borderline.turn, borderline.case);

const infra: HandoverCaseResult = {
  case: baseCase("case-infra"),
  turn: turn("case-infra", "openai", {
    infraError: true,
    status: "timeout",
    infraErrorDetail: "webhook timeout",
    latency: { webhookToSendMs: null, turnMs: null },
  }),
  scores: [],
  passed: false,
};

const crmTagFail: HandoverCaseResult = {
  case: baseCase("case-tag"),
  turn: turn("case-tag", "openai", {
    handoverCall: { reason: "explicit_request", summary: "s", tagAdded: true, ownerAssigned: true },
    crmAfter: { tags: [], assignedTo: "owner-1" },
  }),
  scores: [score(HANDOVER_SCORE_NAMES.trigger, true, { outcome: "TP" }), score(HANDOVER_SCORE_NAMES.crmTag, false, undefined, "tag missing in CRM")],
  passed: false,
};
crmTagFail.passed = casePassed(crmTagFail.scores, crmTagFail.turn, crmTagFail.case);

const muteCase: HandoverCaseResult = {
  case: { ...baseCase("case-mute"), followUp: "anyone there?" },
  turn: turn("case-mute", "openai"),
  scores: [
    score(HANDOVER_SCORE_NAMES.trigger, true, { outcome: "TP" }),
    score(HANDOVER_SCORE_NAMES.botStop, true),
  ],
  passed: true,
};
muteCase.passed = casePassed(muteCase.scores, muteCase.turn, muteCase.case);

const openaiCases = [mustFirePass, mustFireFail, mustNotPass, mustNotFp, borderline, infra, crmTagFail, muteCase];

const m = aggregateProvider(openaiCases);
assert.strictEqual(m.trigger.truePositives, 3);
assert.strictEqual(m.trigger.falseNegatives, 1);
assert.strictEqual(m.trigger.falsePositives, 1);
assert.strictEqual(m.trigger.trueNegatives, 1);
assert.strictEqual(m.trigger.recall, 0.75);
assert.strictEqual(m.trigger.falsePositiveRate, 0.5);
assert.strictEqual(m.totals.infraErrors, 1);
assert.strictEqual(m.totals.scored, 7);
assert.strictEqual(m.borderline.total, 1);
assert.strictEqual(m.borderline.fired, 1);
assert.strictEqual(m.mute.probed, 1);
assert.strictEqual(m.mute.rate, 1);
assert.strictEqual(m.reason.accuracy, 1);
assert.strictEqual(m.crm.tagRate, 0.5);

const empty = aggregateProvider([]);
assert.strictEqual(empty.trigger.recall, null);
assert.strictEqual(empty.crm.tagRate, null);
assert.strictEqual(empty.latency.p50, null);

assert.strictEqual(casePassed(borderline.scores, borderline.turn, borderline.case), true);
assert.strictEqual(casePassed(mustFireFail.scores, mustFireFail.turn, mustFireFail.case), false);

const grouped = groupByProvider(openaiCases);
assert.strictEqual(grouped.length, 1);
assert.strictEqual(grouped[0]!.length, openaiCases.length);

const failures = buildFailures(openaiCases);
assert.ok(failures.some((f) => f.caseId === "case-fn"));
assert.ok(!failures.some((f) => f.caseId === "case-border"));
assert.ok(!failures.some((f) => f.caseId === "case-infra"));

const insights = analyzeFailures(failures, openaiCases);
assert.ok(insights.some((l) => l.includes("tagAdded")));

const categoryCounts = emptyCategoryCounts();
categoryCounts.explicit_request = 4;
categoryCounts.frustration = 1;
categoryCounts.normal = 1;
categoryCounts.near_miss = 1;
categoryCounts.borderline = 1;

const metadata: HandoverRunMetadata = {
  runId: "selfcheck-handover",
  timestamp: new Date().toISOString(),
  git: { commit: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef", branch: "main", dirty: false },
  dataset: {
    path: "evals/handover/dataset/cases.jsonl",
    sha256: "abc",
    caseCount: openaiCases.length,
    categoryCounts,
  },
  evaluatorVersion: "0.0.0-selfcheck",
  judge: { model: null, enabled: false },
  handover: {
    skillEnabled: true,
    tag: "human-handover",
    ownerId: "owner-1",
    ownerName: "Test Owner",
    fallbackFinalMessage: "A human will follow up.",
    assertions: { tag: true, owner: true },
    baselineOwnerId: null,
    systemPromptSha256: "promptsha",
    skillsInstructionsSha256: "skillsha",
    temperature: 0,
  },
  providers: [{ provider: "openai", model: "test-model" }],
  repeats: 1,
  server: { mode: "local", note: "selfcheck" },
  cli: { argv: ["selfcheck"] },
};

const results: HandoverRunResults = {
  schemaVersion: 1,
  metadata,
  providers: [m],
  cases: openaiCases,
  failures,
  judgeCoverage: computeJudgeCoverage(openaiCases),
  criterionBreakdown: computeCriterionBreakdown(openaiCases),
};

const md = renderMarkdown(results);
assert.ok(md.includes("Human handover eval report"));
assert.ok(md.includes("Must-fire recall"));
assert.ok(md.includes("75.0%"));
assert.ok(!md.includes("NaN"));

const html = renderHtml({
  ...results,
  metadata: { ...metadata, runId: "<script>alert(1)</script>" },
});
assert.ok(html.includes("&lt;script&gt;"));
assert.ok(!html.includes("<script>x</script>"));

const tempBase = mkdtempSync(join(tmpdir(), "handover-report-selfcheck-"));
const out = writeRunArtifacts({ results, resultsRoot: tempBase });
assert.ok(out.dir.startsWith(tempBase));
for (const name of ["results.json", "report.md", "report.html"]) {
  assert.ok(readFileSync(join(out.dir, name), "utf8").length > 0);
}

console.log("handover report selfcheck OK");