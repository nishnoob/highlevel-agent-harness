import { createHash } from "node:crypto";
import { parseArgs } from "node:util";

import type { ScoreResult } from "../core/types";
import { getGitInfo } from "../retrieval/report/git-info";
import { readStoredSystemPrompt } from "../retrieval/runner/config-switch";
import { inboundMode } from "../retrieval/runner/highlevel-inbound";
import { createJudge, resolveJudgeModel } from "../retrieval/runner/judge";
import { parseProviderTargets } from "../retrieval/runner/providers";
import { printEvalSetup } from "../retrieval/runner/setup";

import { DEFAULT_DATASET_PATH, datasetHash, loadCases } from "./dataset/load";
import { HANDOVER_CATEGORIES, type HandoverCase, type HandoverCategory } from "./dataset/schema";
import { evaluateCase, EVALUATOR_VERSION } from "./evaluators";
import {
  aggregateProvider,
  casePassed,
  computeCriterionBreakdown,
  computeJudgeCoverage,
  groupByProvider,
} from "./report/aggregate";
import { buildFailures } from "./report/failure-analysis";
import type { HandoverRunMetadata, HandoverRunResults } from "./report/types";
import { writeRunArtifacts } from "./report/write-report";
import { EVAL_TEMPERATURE, executeHandoverRun, PreflightError } from "./runner/execute";
import type { HandoverCaseResult, HandoverEvaluatorContext, HandoverTurn } from "./types";

const USAGE = `Usage: npm run eval:handover -- [options]

  --setup               create/find the sandbox contact + conversation, print their ids, exit
  --providers <list>    openai,anthropic,google or provider=model (default: all three default models)
  --cases <list>        comma-separated case ids or id prefixes (e.g. hf-explicit-)
  --repeats <n>         repeat every case n times per provider (default 1)
  --no-judge            deterministic evaluators only (no LLM-as-a-judge)
  --fail-under <0..1>   exit 1 if any provider's case pass rate is below this
  --interactive-cleanup if CRM cleanup fails at preflight, prompt for manual HighLevel fixes before failing
  --help

Env: EVAL_JUDGE_MODEL, EVAL_JUDGE_CONCURRENCY (default 6), EVAL_INBOUND_MODE=highlevel|direct, EVAL_SERVER_URL (direct mode),
     EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID, EVAL_HIGHLEVEL_CONTACT_ID, EVAL_HIGHLEVEL_CONVERSATION_ID`;

function timestampId(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function selectCases(all: HandoverCase[], filter: string | undefined): HandoverCase[] {
  if (!filter) return all;
  const wanted = filter.split(",").map((s) => s.trim()).filter(Boolean);
  const picked = all.filter((c) => wanted.some((w) => c.id === w || c.id.startsWith(w)));
  const unmatched = wanted.filter((w) => !all.some((c) => c.id === w || c.id.startsWith(w)));
  if (unmatched.length > 0) throw new Error(`--cases matched nothing for: ${unmatched.join(", ")}`);
  return picked;
}

function categoryCounts(cases: HandoverCase[]): Record<HandoverCategory, number> {
  const counts = Object.fromEntries(HANDOVER_CATEGORIES.map((c) => [c, 0])) as Record<HandoverCategory, number>;
  for (const c of cases) counts[c.category] += 1;
  return counts;
}

const JUDGE_CONCURRENCY = Math.max(1, Number.parseInt(process.env.EVAL_JUDGE_CONCURRENCY ?? "6", 10) || 6);

async function evaluateTurns(
  cases: HandoverCase[],
  turns: HandoverTurn[],
  ctx: HandoverEvaluatorContext,
): Promise<HandoverCaseResult[]> {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const gradable = turns.filter((t) => byId.has(t.caseId));
  const results: (HandoverCaseResult | undefined)[] = new Array(gradable.length);
  const startedAt = Date.now();
  const elapsed = () => `${Math.round((Date.now() - startedAt) / 1000)}s`;
  const judge = ctx.judge;
  const concurrency = judge ? JUDGE_CONCURRENCY : 1;

  console.log(
    `\nAll ${turns.length} agent turns finished. ` +
      (judge
        ? `Now grading with the judge model (${resolveJudgeModel()}), ${concurrency} turns at a time.`
        : "Now scoring (no judge)."),
  );

  let judgeCalls = 0;
  let done = 0;
  const inFlight = new Set<string>();
  const heartbeat = setInterval(() => {
    console.log(
      `  ...still grading ${done}/${gradable.length} (${inFlight.size} in flight, ${judgeCalls} judge calls so far, ${elapsed()} elapsed)`,
    );
  }, 15_000);

  let next = 0;
  const worker = async () => {
    while (next < gradable.length) {
      const index = next++;
      const turn = gradable[index];
      const evalCase = byId.get(turn.caseId) as HandoverCase;
      const label = `${turn.provider} / ${turn.caseId}`;
      inFlight.add(label);

      let calls = 0;
      const turnCtx: HandoverEvaluatorContext = judge
        ? {
            ...ctx,
            judge: async (input) => {
              calls += 1;
              judgeCalls += 1;
              return judge(input);
            },
          }
        : ctx;

      const scores: ScoreResult[] = await evaluateCase(evalCase, turn, turnCtx);
      const passed = casePassed(scores, turn, evalCase);
      results[index] = { case: evalCase, turn, scores, passed };
      inFlight.delete(label);
      done += 1;
      console.log(
        `  [grading ${String(done).padStart(String(gradable.length).length)}/${gradable.length}] ${turn.provider.padEnd(9)} ${turn.caseId}` +
          `  ${passed ? "pass" : "FAIL"}${judge ? `  (${calls} judge call${calls === 1 ? "" : "s"})` : ""}  ${elapsed()}`,
      );
    }
  };

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, gradable.length) }, worker));
  } finally {
    clearInterval(heartbeat);
  }
  console.log(`Grading complete: ${done} turns, ${judgeCalls} judge calls, ${elapsed()}.\n`);
  return results.filter((r): r is HandoverCaseResult => r !== undefined);
}

function printSummary(results: HandoverRunResults, dir: string): void {
  console.log("\n=== Handover eval summary ===");
  for (const p of results.providers) {
    const pct = (v: number | null) => (v === null ? "n/a" : `${(v * 100).toFixed(0)}%`);
    console.log(
      `${p.provider.padEnd(10)} ${p.model.padEnd(28)} pass ${p.totals.passed}/${p.totals.scored}` +
        `  must_fire R ${pct(p.trigger.recall)}  FP ${pct(p.trigger.falsePositiveRate)}` +
        `  reason ${pct(p.reason.accuracy)}` +
        `  CRM tag ${pct(p.crm.tagRate)} owner ${pct(p.crm.ownerRate)}` +
        `  mute ${pct(p.mute.rate)} (${p.mute.probed} probed)` +
        `  final-msg ${pct(p.finalMessage.passRate)}` +
        `  borderline fired ${p.borderline.fired}/${p.borderline.total}` +
        `  infra ${p.totals.infraErrors}` +
        `  p50 ${p.latency.p50 === null ? "n/a" : `${(p.latency.p50 / 1000).toFixed(1)}s`}`,
    );
  }
  console.log(`failed checks: ${results.failures.length}`);
  console.log(`report: ${dir}/report.md`);
  console.log(`json:   ${dir}/results.json`);
  console.log(`html:   ${dir}/report.html`);
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      setup: { type: "boolean", default: false },
      providers: { type: "string" },
      cases: { type: "string" },
      repeats: { type: "string", default: "1" },
      "no-judge": { type: "boolean", default: false },
      "fail-under": { type: "string" },
      "interactive-cleanup": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    allowPositionals: true,
  });

  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (values.setup) {
    await printEvalSetup();
    return 0;
  }

  const repeats = Math.max(1, Number.parseInt(values.repeats ?? "1", 10) || 1);
  const failUnder = values["fail-under"] === undefined ? null : Number(values["fail-under"]);
  const judgeEnabled = !values["no-judge"];
  const interactiveCleanup = Boolean(values["interactive-cleanup"]);

  const allCases = loadCases();
  const cases = selectCases(allCases, values.cases);
  const providers = parseProviderTargets(values.providers);

  const judge = judgeEnabled ? createJudge() : undefined;
  const runId = `${timestampId()}-${(getGitInfo().commit ?? "nogit").slice(0, 7)}`;
  console.log(
    `run ${runId}: ${cases.length} cases x ${providers.length} providers x ${repeats} repeat(s), ` +
      `inbound=${inboundMode()}, judge=${judge ? resolveJudgeModel() : "off"}`,
  );

  const executed = await executeHandoverRun({
    cases,
    providers,
    repeats,
    runId,
    interactiveCleanup,
  });

  const systemPrompt = await readStoredSystemPrompt();
  const systemPromptSha256 = systemPrompt
    ? createHash("sha256").update(systemPrompt, "utf8").digest("hex")
    : null;

  const caseResults = await evaluateTurns(cases, executed.turns, { judge });

  const metadata: HandoverRunMetadata = {
    runId,
    timestamp: new Date().toISOString(),
    git: getGitInfo(),
    dataset: {
      path: DEFAULT_DATASET_PATH,
      sha256: datasetHash(),
      caseCount: cases.length,
      categoryCounts: categoryCounts(cases),
    },
    evaluatorVersion: EVALUATOR_VERSION,
    judge: { model: judge ? resolveJudgeModel() : null, enabled: Boolean(judge) },
    handover: {
      skillEnabled: executed.skill.enabled,
      tag: executed.settings.tag,
      ownerId: executed.settings.assignedUserId,
      ownerName: executed.ownerName,
      fallbackFinalMessage: executed.settings.fallbackFinalMessage,
      assertions: {
        tag: executed.expectedCrm.tag !== null,
        owner: executed.expectedCrm.ownerId !== null,
      },
      baselineOwnerId: executed.expectedCrm.baselineOwnerId,
      systemPromptSha256,
      skillsInstructionsSha256: executed.skill.instructionsSha256,
      temperature: EVAL_TEMPERATURE,
    },
    providers: providers.map((p) => ({ provider: p.provider, model: p.model })),
    repeats,
    server: {
      mode: `inbound:${inboundMode()}`,
      note: "Latency = webhook_events.created_at -> agent reply messages.created_at on the user's own running server.",
    },
    cli: { argv: process.argv.slice(2) },
  };

  const results: HandoverRunResults = {
    schemaVersion: 1,
    metadata,
    providers: groupByProvider(caseResults).map(aggregateProvider),
    cases: caseResults,
    failures: buildFailures(caseResults),
    judgeCoverage: computeJudgeCoverage(caseResults),
    criterionBreakdown: computeCriterionBreakdown(caseResults),
    judgeCalibrationVerified: process.env.EVAL_HANDOVER_JUDGE_CALIBRATION_OK === "1" ? true : undefined,
  };

  const { dir } = writeRunArtifacts({ results });
  printSummary(results, dir);

  const infra = results.providers.reduce((n, p) => n + p.totals.infraErrors, 0);
  if (infra > 0) {
    console.error(`\n${infra} infra error(s): excluded from quality metrics, see the Infra errors section of the report.`);
    return 1;
  }
  if (failUnder !== null) {
    const below = results.providers.filter(
      (p) => p.totals.scored > 0 && p.totals.passed / p.totals.scored < failUnder,
    );
    if (below.length > 0) {
      console.error(`pass rate below ${failUnder} for: ${below.map((p) => p.provider).join(", ")}`);
      return 1;
    }
  }
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    if (err instanceof PreflightError) {
      console.error(`\n${err.message}`);
      for (const c of err.report.checks) console.error(`  [${c.ok ? "ok" : "FAIL"}] ${c.name}: ${c.detail}`);
    } else {
      console.error(err);
    }
    process.exit(1);
  });