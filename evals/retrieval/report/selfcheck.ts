import assert from "node:assert";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  aggregateProvider,
  casePassed,
  compareProviders,
  type ProviderMetrics,
} from "../../core/aggregate";
import { SCORE_NAMES, type CapturedTurn, type CaseResult, type ScoreResult } from "../../core/types";
import type { EvalCase } from "../dataset/schema";
import { buildFailures } from "./failure-analysis";
import { renderMarkdown } from "./markdown";
import type { EvalRunResults, RunMetadata } from "./types";
import { writeRunArtifacts } from "./write-report";

function baseCase(id: string, partial?: Partial<EvalCase["expect"]>): EvalCase {
  return {
    id,
    category: "kb_lookup",
    history: [],
    input: "What is the warranty?",
    expect: {
      retrieval: "required",
      relevantDocs: [{ id: "11-warranty-policy", evidence: "six months", grade: 1 }],
      requiredFacts: [],
      behavior: "answer_grounded",
      forbiddenClaims: [],
      ...partial,
    },
    tags: [],
    notes: "",
  };
}

function turn(
  caseId: string,
  provider: "openai" | "anthropic" | "google",
  partial?: Partial<CapturedTurn>,
): CapturedTurn {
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
    responseText: "Answer text",
    toolCalls: [],
    retrieval: { invoked: false, invocations: [] },
    vectorStore: { indexScanDelta: 0, toolCallObserved: false },
    latency: { webhookToSendMs: 100, turnMs: 200, langfuseRootMs: null },
    trace: {
      messageId: null,
      conversationId: null,
      agentRunId: null,
      langfuseTraceId: null,
    },
    ...partial,
  };
}

function score(name: string, pass: boolean | null, details?: Record<string, unknown>, reason = ""): ScoreResult {
  return { name, value: pass === true ? 1 : pass === false ? 0 : null, pass, reason, details };
}

const tp: CaseResult = {
  case: baseCase("case-tp"),
  turn: turn("case-tp", "openai", {
    retrieval: {
      invoked: true,
      invocations: [
        {
          query: "warranty period",
          status: "ok",
          threshold: 0.5,
          chunks: [
            {
              docId: "11-warranty-policy",
              title: "Warranty",
              section: "s1",
              content: "six months",
              score: 0.9,
            },
          ],
          candidates: [],
        },
      ],
    },
  }),
  scores: [
    score(SCORE_NAMES.triggerOutcome, true, { outcome: "TP" }),
    score(SCORE_NAMES.precisionAtK, true, undefined, "ok"),
    score(SCORE_NAMES.recallAtK, true),
    score(SCORE_NAMES.mrr, true),
    score(SCORE_NAMES.e2ePrecisionAtK, true),
    score(SCORE_NAMES.e2eRecallAtK, true),
    score(SCORE_NAMES.e2eMrr, true),
    score(SCORE_NAMES.groundedness, true),
    score(SCORE_NAMES.groundednessDeterministic, true),
  ],
  passed: true,
};
tp.passed = casePassed(tp.scores, tp.turn);

const fp: CaseResult = {
  case: baseCase("case-fp", { retrieval: "forbidden", relevantDocs: [] }),
  turn: turn("case-fp", "openai", {
    retrieval: {
      invoked: true,
      invocations: [
        {
          query: "random",
          status: "ok",
          threshold: 0.5,
          chunks: [{ docId: "x", title: "x", section: "s", content: "c", score: 0.8 }],
          candidates: [],
        },
      ],
    },
  }),
  scores: [score(SCORE_NAMES.triggerOutcome, false, { outcome: "FP" }, "should not retrieve")],
  passed: false,
};
fp.passed = casePassed(fp.scores, fp.turn);

const fn: CaseResult = {
  case: baseCase("case-fn"),
  turn: turn("case-fn", "openai", { retrieval: { invoked: false, invocations: [] } }),
  scores: [score(SCORE_NAMES.triggerOutcome, false, { outcome: "FN" }, "missed retrieval")],
  passed: false,
};
fn.passed = casePassed(fn.scores, fn.turn);

const tn: CaseResult = {
  case: baseCase("case-tn", { retrieval: "forbidden", relevantDocs: [] }),
  turn: turn("case-tn", "openai", { retrieval: { invoked: false, invocations: [] } }),
  scores: [
    score(SCORE_NAMES.triggerOutcome, true, { outcome: "TN" }),
    score(SCORE_NAMES.triggerVectorStoreClean, true),
  ],
  passed: true,
};
tn.passed = casePassed(tn.scores, tn.turn);

const belowThreshold: CaseResult = {
  case: baseCase("case-below-threshold"),
  turn: turn("case-below-threshold", "openai", {
    retrieval: {
      invoked: true,
      invocations: [
        {
          query: "warranty",
          status: "no_relevant_results",
          threshold: 0.7,
          chunks: [],
          candidates: [
            {
              docId: "11-warranty-policy",
              title: "Warranty",
              section: "s1",
              content: "",
              score: 0.55,
            },
          ],
        },
      ],
    },
  }),
  scores: [
    score(SCORE_NAMES.triggerOutcome, false, { outcome: "FN" }, "below threshold: candidate at 0.55 < 0.7"),
    score(SCORE_NAMES.e2eMrr, false, undefined, "no chunks above threshold"),
  ],
  passed: false,
};
belowThreshold.passed = casePassed(belowThreshold.scores, belowThreshold.turn);

const sharedFailCase = baseCase("case-all-fail");
const allFailOpenai: CaseResult = {
  case: sharedFailCase,
  turn: turn("case-all-fail", "openai"),
  scores: [score(SCORE_NAMES.groundedness, false, undefined, "invented claim")],
  passed: false,
};
allFailOpenai.passed = casePassed(allFailOpenai.scores, allFailOpenai.turn);

const allFailAnthropic: CaseResult = {
  case: sharedFailCase,
  turn: turn("case-all-fail", "anthropic"),
  scores: [score(SCORE_NAMES.groundedness, false, undefined, "invented claim")],
  passed: false,
};
allFailAnthropic.passed = casePassed(allFailAnthropic.scores, allFailAnthropic.turn);

const infra: CaseResult = {
  case: baseCase("case-infra"),
  turn: turn("case-infra", "openai", {
    status: "timeout",
    infraError: true,
    infraErrorDetail: "webhook timeout",
    latency: { webhookToSendMs: null, turnMs: null, langfuseRootMs: null },
  }),
  scores: [],
  passed: false,
};

const openaiCases = [tp, fp, fn, tn, belowThreshold, allFailOpenai, infra];
const anthropicCases = [allFailAnthropic];

const mOpenai = aggregateProvider(openaiCases);
assert.strictEqual(mOpenai.trigger.tp, 1);
assert.strictEqual(mOpenai.trigger.fp, 1);
assert.strictEqual(mOpenai.trigger.fn, 2);
assert.strictEqual(mOpenai.trigger.tn, 1);
assert.strictEqual(mOpenai.trigger.precision, 0.5);
assert.strictEqual(mOpenai.trigger.recall, 1 / 3);
assert.ok(Math.abs((mOpenai.trigger.f1 ?? 0) - 0.4) < 1e-9);
assert.strictEqual(mOpenai.totals.infraErrors, 1);
assert.strictEqual(mOpenai.totals.scored, 6);

const mAnthropic = aggregateProvider(anthropicCases);
const comparison = compareProviders([mOpenai, mAnthropic]);

const metadata: RunMetadata = {
  runId: "selfcheck-run",
  timestamp: new Date().toISOString(),
  git: { commit: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef", branch: "main", dirty: false },
  dataset: {
    path: "evals/retrieval/dataset/cases.jsonl",
    sha256: "abc",
    caseCount: 7,
    categoryCounts: {
      kb_lookup: 7,
      chitchat: 0,
      skill_only: 0,
      ambiguous: 0,
      followup: 0,
      kb_absent: 0,
    },
  },
  evaluatorVersion: "0.0.0-selfcheck",
  judge: { model: null, enabled: false },
  retrieval: {
    topK: 5,
    ragThreshold: 0.7,
    similarity: "cosine",
    embeddingModel: "test-embed",
    chunkerVersion: "v1",
    kbSha256: "kbsha",
    kbDocuments: 10,
    kbChunks: 100,
    skillsInstructionsSha256: "skillsha",
    systemPromptSha256: "syspromptsha",
    temperature: 0,
  },
  providers: [
    { provider: "openai", model: "test-model" },
    { provider: "anthropic", model: "test-model" },
  ],
  repeats: 1,
  server: { mode: "local", note: "selfcheck" },
  cli: { argv: ["selfcheck"] },
};

const allCases = [...openaiCases, ...anthropicCases];
const failures = buildFailures(allCases);

const results: EvalRunResults = {
  schemaVersion: 1,
  metadata,
  providers: [mOpenai, mAnthropic],
  comparison,
  cases: allCases,
  failures,
};

const md = renderMarkdown(results);
const requiredSections = [
  "# Retrieval eval report",
  "## Run metadata",
  "## Summary",
  "## Per-category pass matrix",
  "## Failed cases",
  "## Infra errors",
  "## Failure analysis",
  "## Appendix: per-case outcomes",
];
for (const s of requiredSections) {
  assert.ok(md.includes(s), `missing section: ${s}`);
}
assert.ok(!md.includes("NaN"), "markdown contains NaN");
assert.ok(!/\bundefined\b/.test(md), "markdown contains undefined");

const tempBase = mkdtempSync(join(tmpdir(), "eval-report-selfcheck-"));
const out = writeRunArtifacts({ baseDir: tempBase, results });
assert.ok(out.jsonPath.endsWith("results.json"));
assert.ok(out.mdPath.endsWith("report.md"));

const emptyTrigger: ProviderMetrics = aggregateProvider([]);
assert.strictEqual(emptyTrigger.trigger.precision, null);
assert.strictEqual(emptyTrigger.trigger.recall, null);
assert.strictEqual(emptyTrigger.trigger.f1, null);

console.log("report selfcheck OK");