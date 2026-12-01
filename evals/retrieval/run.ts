import { parseArgs } from "node:util";

import { aggregateProvider, casePassed, compareProviders } from "../core/aggregate";
import type { CapturedTurn, CaseResult, EvaluatorContext } from "../core/types";
import { DEFAULT_DATASET_PATH, datasetHash, loadCases } from "./dataset/load";
import { CASE_CATEGORIES, type CaseCategory, type EvalCase } from "./dataset/schema";
import { validateCaseRefs } from "./dataset/validate-refs";
import { evaluateCase, EVALUATOR_VERSION } from "./evaluators";
import { buildFailures } from "./report/failure-analysis";
import { getGitInfo } from "./report/git-info";
import type { EvalRunResults, RunMetadata } from "./report/types";
import { writeRunArtifacts } from "./report/write-report";
import { readStoredSystemPrompt } from "./runner/config-switch";
import { describeRetrievalConfig } from "./runner/describe-run-config";
import { EVAL_TEMPERATURE, executeRun, PreflightError } from "./runner/execute";
import { inboundMode } from "./runner/highlevel-inbound";
import { createJudge, resolveJudgeModel } from "./runner/judge";
import { parseProviderTargets } from "./runner/providers";
import { printEvalSetup } from "./runner/setup";

const USAGE = `Usage: npm run eval:retrieval -- [options]

  --setup               create/find the sandbox contact + conversation, print their ids, exit
  --providers <list>    openai,anthropic,google or provider=model (default: all three default models)
  --cases <list>        comma-separated case ids or id prefixes (e.g. kb-,chitchat-greeting)
  --repeats <n>         repeat every case n times per provider (default 1)
  --no-judge            deterministic evaluators only (no LLM-as-a-judge)
  --langfuse            publish dataset runs + scores to Langfuse (needs LANGFUSE_* env)
  --fail-under <0..1>   exit 1 if any provider's case pass rate is below this
  --help

Env: EVAL_JUDGE_MODEL, EVAL_JUDGE_CONCURRENCY (default 6), EVAL_INBOUND_MODE=highlevel|direct, EVAL_SERVER_URL (direct mode),
     EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID, EVAL_HIGHLEVEL_CONTACT_ID, EVAL_HIGHLEVEL_CONVERSATION_ID`;

function timestampId(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function selectCases(all: EvalCase[], filter: string | undefined): EvalCase[] {
  if (!filter) return all;
  const wanted = filter.split(",").map((s) => s.trim()).filter(Boolean);
  const picked = all.filter((c) => wanted.some((w) => c.id === w || c.id.startsWith(w)));
  const unmatched = wanted.filter((w) => !all.some((c) => c.id === w || c.id.startsWith(w)));
  if (unmatched.length > 0) throw new Error(`--cases matched nothing for: ${unmatched.join(", ")}`);
  return picked;
}

function categoryCounts(cases: EvalCase[]): Record<CaseCategory, number> {
  const counts = Object.fromEntries(CASE_CATEGORIES.map((c) => [c, 0])) as Record<CaseCategory, number>;
  for (const c of cases) counts[c.category] += 1;
  return counts;
}

/** Grading concurrency (judge calls are independent per turn). Lower it if OpenRouter returns 429s. */
const JUDGE_CONCURRENCY = Math.max(1, Number.parseInt(process.env.EVAL_JUDGE_CONCURRENCY ?? "6", 10) || 6);

async function evaluateTurns(
  cases: EvalCase[],
  turns: CapturedTurn[],
  ctx: EvaluatorContext,
): Promise<CaseResult[]> {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const gradable = turns.filter((t) => byId.has(t.caseId));
  const results: (CaseResult | undefined)[] = new Array(gradable.length);
  const startedAt = Date.now();
  const elapsed = () => `${Math.round((Date.now() - startedAt) / 1000)}s`;
  const judge = ctx.judge;
  const concurrency = judge ? JUDGE_CONCURRENCY : 1;

  console.log(
    `\nAll ${turns.length} agent turns finished. ` +
      (judge
        ? `Now grading with the judge model (${resolveJudgeModel()}), ${concurrency} turns at a time. Each line below is one graded turn.`
        : "Now scoring (no judge)."),
  );

  let judgeCalls = 0;
  let done = 0;
  const inFlight = new Set<string>();
  // Heartbeat: if grading is slow, still show the run is alive.
  const heartbeat = setInterval(() => {
    console.log(
      `  ...still grading ${done}/${gradable.length} (${inFlight.size} in flight, ${judgeCalls} judge calls so far, ${elapsed()} elapsed)`,
    );
  }, 15_000);

  // Worker pool: each worker pulls the next ungraded turn. Results keep the original turn order.
  let next = 0;
  const worker = async () => {
    while (next < gradable.length) {
      const index = next++;
      const turn = gradable[index];
      const evalCase = byId.get(turn.caseId) as EvalCase;
      const label = `${turn.provider} / ${turn.caseId}`;
      inFlight.add(label);

      let calls = 0;
      const turnCtx: EvaluatorContext = judge
        ? {
            ...ctx,
            judge: async (input) => {
              calls += 1;
              judgeCalls += 1;
              return judge(input);
            },
          }
        : ctx;

      const scores = await evaluateCase(evalCase, turn, turnCtx);
      const passed = casePassed(scores, turn);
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
  return results.filter((r): r is CaseResult => r !== undefined);
}

function groupByProvider(results: CaseResult[]): CaseResult[][] {
  const groups = new Map<string, CaseResult[]>();
  for (const r of results) {
    const key = `${r.turn.provider}|${r.turn.model}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()];
}

function printSummary(results: EvalRunResults, dir: string): void {
  console.log("\n=== Retrieval eval summary ===");
  for (const p of results.providers) {
    const pct = (v: number | null) => (v === null ? "n/a" : `${(v * 100).toFixed(0)}%`);
    const num = (v: number | null) => (v === null ? "n/a" : v.toFixed(2));
    console.log(
      `${p.provider.padEnd(10)} ${p.model.padEnd(28)} pass ${p.totals.passed}/${p.totals.scored}` +
        `  trigger P ${pct(p.trigger.precision)} R ${pct(p.trigger.recall)} F1 ${num(p.trigger.f1)}` +
        `  MRR ${num(p.ranking.mrr)}  p50 ${p.latency.p50 === null ? "n/a" : `${(p.latency.p50 / 1000).toFixed(1)}s`}` +
        `  infra errors ${p.totals.infraErrors}`,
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
      langfuse: { type: "boolean", default: false },
      "fail-under": { type: "string" },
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

  const allCases = loadCases();
  const problems = validateCaseRefs(allCases);
  if (problems.length > 0) {
    console.error("dataset references do not match knowledge-base/:\n  " + problems.join("\n  "));
    return 1;
  }
  const cases = selectCases(allCases, values.cases);
  const providers = parseProviderTargets(values.providers);

  let langfuse: typeof import("./integrations/langfuse") | null = null;
  if (values.langfuse) {
    langfuse = await import("./integrations/langfuse");
    if (!langfuse.isLangfuseConfigured()) {
      console.error("--langfuse needs LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and LANGFUSE_BASE_URL");
      return 1;
    }
    console.log(langfuse.publishSelfDescribe());
  }

  const judge = judgeEnabled ? createJudge() : undefined;
  const runId = `${timestampId()}-${(getGitInfo().commit ?? "nogit").slice(0, 7)}`;
  console.log(
    `run ${runId}: ${cases.length} cases x ${providers.length} providers x ${repeats} repeat(s), ` +
      `inbound=${inboundMode()}, judge=${judge ? resolveJudgeModel() : "off"}`,
  );

  const turns = await executeRun({ cases, providers, repeats, runId });

  const retrievalConfig = await describeRetrievalConfig();
  const systemPrompt = await readStoredSystemPrompt();

  if (langfuse) {
    // The server exports spans asynchronously; give it a moment, then read root-span durations as a cross-check.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const traceIds = turns.map((t) => t.trace.langfuseTraceId).filter((id): id is string => Boolean(id));
    const durations = await langfuse.fetchRootSpanDurationsMs(traceIds).catch(() => new Map<string, number>());
    for (const turn of turns) {
      const ms = turn.trace.langfuseTraceId ? durations.get(turn.trace.langfuseTraceId) : undefined;
      if (ms !== undefined) turn.latency.langfuseRootMs = ms;
    }
  }

  const caseResults = await evaluateTurns(cases, turns, { topK: retrievalConfig.tool.topK, judge });
  const providerMetrics = groupByProvider(caseResults).map(aggregateProvider);

  const { createHash } = await import("node:crypto");
  const metadata: RunMetadata = {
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
    retrieval: {
      topK: retrievalConfig.tool.topK,
      ragThreshold: retrievalConfig.tool.ragThreshold,
      similarity: retrievalConfig.similarity,
      embeddingModel: retrievalConfig.embeddingModel,
      chunkerVersion: retrievalConfig.chunkerVersion,
      kbSha256: retrievalConfig.kb.filesSha256,
      kbDocuments: retrievalConfig.kb.documentCount,
      kbChunks: retrievalConfig.kb.chunkCount,
      skillsInstructionsSha256: retrievalConfig.skillsInstructionsSha256,
      systemPromptSha256: systemPrompt ? createHash("sha256").update(systemPrompt, "utf8").digest("hex") : null,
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

  const results: EvalRunResults = {
    schemaVersion: 1,
    metadata,
    providers: providerMetrics,
    comparison: compareProviders(providerMetrics),
    cases: caseResults,
    failures: buildFailures(caseResults),
  };

  const { dir } = writeRunArtifacts({ results });
  printSummary(results, dir);

  if (langfuse) {
    const summary = await langfuse.publishToLangfuse({
      runId,
      cases: caseResults,
      metadata: { ...metadata, argv: undefined },
    });
    console.log(
      `\nLangfuse: ${summary.itemsUpserted} items, ${summary.runItemsCreated} run items, ` +
        `${summary.scoresPosted} scores, ${summary.skipped.length} skipped, ${summary.errors.length} errors`,
    );
    console.log(`runs: ${summary.runNames.join(", ")}\n${summary.url}`);
    for (const e of summary.errors.slice(0, 10)) console.log(`  langfuse error: ${e}`);
  }

  const infra = providerMetrics.reduce((n, p) => n + p.totals.infraErrors, 0);
  if (infra > 0) {
    console.error(`\n${infra} infra error(s): excluded from quality metrics, see the Infra errors section of the report.`);
    return 1;
  }
  if (failUnder !== null) {
    const below = providerMetrics.filter((p) => p.totals.scored > 0 && p.totals.passed / p.totals.scored < failUnder);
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
