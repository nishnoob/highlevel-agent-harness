import { createHash } from "node:crypto";
import { parseArgs } from "node:util";

import { getGitInfo } from "../retrieval/report/git-info";
import { readStoredSystemPrompt } from "../retrieval/runner/config-switch";
import { inboundMode } from "../retrieval/runner/highlevel-inbound";
import { parseProviderTargets } from "../retrieval/runner/providers";
import { printEvalSetup } from "../retrieval/runner/setup";

import { DEFAULT_DATASET_PATH, datasetHash, loadCases } from "./dataset/load";
import type { NoToolCase } from "./dataset/schema";
import { evaluateCase, EVALUATOR_VERSION } from "./evaluators";
import { aggregateProvider, casePassed, categoryCounts, groupByProvider } from "./report/aggregate";
import { buildFailures } from "./report/failure-analysis";
import type { NoToolCaseResult } from "./types";
import type { NoToolRunMetadata, NoToolRunResults } from "./report/types";
import { writeLatencyArtifactsFromNoTool } from "../latency/report/write-report";
import { writeRunArtifacts } from "./report/write-report";
import { EVAL_TEMPERATURE, executeNoToolRun, PreflightError } from "./runner/execute";

const USAGE = `Usage: npm run eval:no-tool -- [options]

  --setup               create/find the sandbox contact + conversation, print their ids, exit
  --providers <list>    openai,anthropic,google or provider=model (default: all three default models)
  --cases <list>        comma-separated case ids or id prefixes (e.g. no-tool-greeting)
  --repeats <n>         repeat every case n times per provider (default 1)
  --fail-under <0..1>   exit 1 if any provider's case pass rate is below this
  --help

Env: EVAL_INBOUND_MODE=highlevel|direct, EVAL_SERVER_URL (direct mode),
     EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID, EVAL_HIGHLEVEL_CONTACT_ID, EVAL_HIGHLEVEL_CONVERSATION_ID`;

function timestampId(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function selectCases(all: NoToolCase[], filter: string | undefined): NoToolCase[] {
  if (!filter) return all;
  const wanted = filter.split(",").map((s) => s.trim()).filter(Boolean);
  const picked = all.filter((c) => wanted.some((w) => c.id === w || c.id.startsWith(w)));
  const unmatched = wanted.filter((w) => !all.some((c) => c.id === w || c.id.startsWith(w)));
  if (unmatched.length > 0) throw new Error(`--cases matched nothing for: ${unmatched.join(", ")}`);
  return picked;
}

function printSummary(results: NoToolRunResults, dir: string): void {
  console.log("\n=== No-tool eval summary ===");
  for (const p of results.providers) {
    const pct = (v: number | null) => (v === null ? "n/a" : `${(v * 100).toFixed(0)}%`);
    console.log(
      `${p.provider.padEnd(10)} ${p.model.padEnd(28)} pass ${p.totals.passed}/${p.totals.scored}` +
        `  zero-tool ${pct(p.noTools.passRate)}` +
        `  reply ${pct(p.reply.passRate)}` +
        `  infra ${p.totals.infraErrors}` +
        `  p50 ${p.latency.p50 === null ? "n/a" : `${(p.latency.p50 / 1000).toFixed(2)}s`}` +
        `  p95 ${p.latency.p95 === null ? "n/a" : `${(p.latency.p95 / 1000).toFixed(2)}s`}`,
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

  const allCases = loadCases();
  const cases = selectCases(allCases, values.cases);
  const providers = parseProviderTargets(values.providers);

  const runId = `${timestampId()}-${(getGitInfo().commit ?? "nogit").slice(0, 7)}`;
  console.log(
    `run ${runId}: ${cases.length} cases x ${providers.length} providers x ${repeats} repeat(s), ` +
      `inbound=${inboundMode()}, judge=off (deterministic only)`,
  );

  const turns = await executeNoToolRun({ cases, providers, repeats, runId });

  console.log(`\nAll ${turns.length} agent turns finished. Scoring (no judge).`);

  const byId = new Map(cases.map((c) => [c.id, c]));
  const graded: NoToolCaseResult[] = [];
  for (const turn of turns.filter((t) => byId.has(t.caseId))) {
    const evalCase = byId.get(turn.caseId) as NoToolCase;
    const scores = await evaluateCase(evalCase, turn, {});
    graded.push({ case: evalCase, turn, scores, passed: casePassed(scores, turn) });
  }

  const systemPrompt = await readStoredSystemPrompt();
  const systemPromptSha256 = systemPrompt
    ? createHash("sha256").update(systemPrompt, "utf8").digest("hex")
    : null;

  const metadata: NoToolRunMetadata = {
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
    providers: providers.map((p) => ({ provider: p.provider, model: p.model })),
    repeats,
    server: {
      mode: `inbound:${inboundMode()}`,
      note: "Latency = webhook_events.created_at -> agent reply messages.created_at on the user's own running server.",
    },
    cli: { argv: process.argv.slice(2) },
    systemPromptSha256,
    temperature: EVAL_TEMPERATURE,
  };

  const results: NoToolRunResults = {
    schemaVersion: 1,
    metadata,
    providers: groupByProvider(graded).map(aggregateProvider),
    cases: graded,
    failures: buildFailures(graded),
  };

  const { dir } = writeRunArtifacts({ results });
  const { dir: latencyDir } = writeLatencyArtifactsFromNoTool({ source: results });
  printSummary(results, dir);
  console.log(`latency report: ${latencyDir}/report.html`);

  const infra = results.providers.reduce((n, p) => n + p.totals.infraErrors, 0);
  if (infra > 0) {
    console.error(`\n${infra} infra error(s): excluded from quality metrics, see the report.`);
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