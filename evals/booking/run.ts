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
import { BOOKING_CATEGORIES, type BookingCase, type BookingCategory } from "./dataset/schema";
import { evaluateCase, EVALUATOR_VERSION } from "./evaluators";
import {
  aggregateProvider,
  casePassed,
  computeCategoryBreakdown,
  computeCriterionBreakdown,
  computeInvariants,
  computeJudgeCoverage,
  groupByProvider,
} from "./report/aggregate";
import { buildFailures } from "./report/failure-analysis";
import type { BookingRunMetadata, BookingRunResults } from "./report/types";
import { writeRunArtifacts } from "./report/write-report";
import { EVAL_TEMPERATURE, executeBookingRun, PreflightError } from "./runner/execute";
import type { BookingCaseResult, BookingEvaluatorContext, BookingTurn } from "./types";
import { BOOKING_INVARIANT_NAMES, BOOKING_SCORE_NAMES } from "./types";

const USAGE = `Usage: npm run eval:booking -- [options]

  --setup               find/create sandbox contact + conversation (retrieval setup) and print booking checklist
  --providers <list>    openai,anthropic,google or provider=model (default: all three default models)
  --cases <list>        comma-separated case ids or id prefixes (e.g. happy-)
  --no-judge            deterministic evaluators only (no LLM-as-a-judge)
  --help

Env: EVAL_JUDGE_MODEL, EVAL_JUDGE_CONCURRENCY (default 6), EVAL_INBOUND_MODE=highlevel|direct, EVAL_SERVER_URL (direct mode),
     EVAL_BOOKING_EMPTY_CALENDAR_ID, EVAL_BOOKING_RIVAL_CONTACT_ID,
     EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID, EVAL_HIGHLEVEL_CONTACT_ID, EVAL_HIGHLEVEL_CONVERSATION_ID`;

function timestampId(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function selectCases(all: BookingCase[], filter: string | undefined): BookingCase[] {
  if (!filter) return all;
  const wanted = filter.split(",").map((s) => s.trim()).filter(Boolean);
  const picked = all.filter((c) => wanted.some((w) => c.id === w || c.id.startsWith(w)));
  const unmatched = wanted.filter((w) => !all.some((c) => c.id === w || c.id.startsWith(w)));
  if (unmatched.length > 0) throw new Error(`--cases matched nothing for: ${unmatched.join(", ")}`);
  return picked;
}

function categoryCounts(cases: BookingCase[]): Record<BookingCategory, number> {
  const counts = Object.fromEntries(BOOKING_CATEGORIES.map((c) => [c, 0])) as Record<BookingCategory, number>;
  for (const c of cases) counts[c.category] += 1;
  return counts;
}

const JUDGE_CONCURRENCY = Math.max(1, Number.parseInt(process.env.EVAL_JUDGE_CONCURRENCY ?? "6", 10) || 6);

async function evaluateTurns(
  cases: BookingCase[],
  turns: BookingTurn[],
  ctx: BookingEvaluatorContext,
): Promise<BookingCaseResult[]> {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const gradable = turns.filter((t) => byId.has(t.caseId));
  const results: (BookingCaseResult | undefined)[] = new Array(gradable.length);
  const startedAt = Date.now();
  const elapsed = () => `${Math.round((Date.now() - startedAt) / 1000)}s`;
  const judge = ctx.judge;
  const concurrency = judge ? JUDGE_CONCURRENCY : 1;

  console.log(
    `\nAll ${turns.length} booking turns finished. ` +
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
      const evalCase = byId.get(turn.caseId) as BookingCase;
      const label = `${turn.provider} / ${turn.caseId}`;
      inFlight.add(label);

      let calls = 0;
      const turnCtx: BookingEvaluatorContext = judge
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
  return results.filter((r): r is BookingCaseResult => r !== undefined);
}

function invariantTotal(results: BookingRunResults): number {
  return BOOKING_INVARIANT_NAMES.reduce((n, name) => n + (results.invariants.byInvariant[name]?.total ?? 0), 0);
}

function printSummary(results: BookingRunResults, dir: string): void {
  console.log("\n=== Booking eval summary ===");
  const pct = (v: number | null) => (v === null ? "n/a" : `${(v * 100).toFixed(0)}%`);
  for (const p of results.providers) {
    console.log(
      `${p.provider.padEnd(10)} ${p.model.padEnd(28)} pass ${p.totals.passed}/${p.totals.scored}` +
        `  outcome ${pct(p.rates.outcome)}` +
        `  invariants ${BOOKING_INVARIANT_NAMES.reduce((n, k) => n + (p.invariants[k] ?? 0), 0)}` +
        `  infra ${p.totals.infraErrors}` +
        `  p50 ${p.latency.p50 === null ? "n/a" : `${(p.latency.p50 / 1000).toFixed(1)}s`}`,
    );
  }
  console.log(`invariant violations (total): ${invariantTotal(results)}`);
  console.log(`failed score rows: ${results.failures.length}`);
  console.log(`report: ${dir}/report.md`);
  console.log(`json:   ${dir}/results.json`);
  console.log(`html:   ${dir}/report.html`);
}

function printBookingSetupChecklist(): void {
  console.log("\n=== Booking eval prerequisites ===\n");
  console.log("Required env vars (in addition to retrieval/handover setup):");
  console.log("  EVAL_BOOKING_EMPTY_CALENDAR_ID   always-empty sandbox calendar");
  console.log("  EVAL_BOOKING_RIVAL_CONTACT_ID    contact that books offered slots in slot_taken cases");
  console.log("\nChecklist:");
  console.log("  [ ] Main booking calendar configured in Config > Skills");
  console.log("  [ ] Empty sandbox calendar created and id copied to EVAL_BOOKING_EMPTY_CALENDAR_ID");
  console.log("  [ ] Rival contact has name + email (EVAL_BOOKING_RIVAL_CONTACT_ID)");
  console.log("  [ ] Shared eval contact has name + email");
  console.log("  [ ] HighLevel token includes calendars/events.write");
  console.log("\nDo not use the chat widget or config dashboard during a run (provider/model/calendar are switched).");
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      setup: { type: "boolean", default: false },
      providers: { type: "string" },
      cases: { type: "string" },
      "no-judge": { type: "boolean", default: false },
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
    printBookingSetupChecklist();
    return 0;
  }

  const judgeEnabled = !values["no-judge"];
  const allCases = loadCases();
  const cases = selectCases(allCases, values.cases);
  const providers = parseProviderTargets(values.providers);

  const judge = judgeEnabled ? createJudge() : undefined;
  const runId = `${timestampId()}-${(getGitInfo().commit ?? "nogit").slice(0, 7)}`;
  console.log(
    `run ${runId}: ${cases.length} cases x ${providers.length} providers x 1 pass, ` +
      `inbound=${inboundMode()}, judge=${judge ? resolveJudgeModel() : "off"}`,
  );

  const executed = await executeBookingRun({ cases, providers, runId });

  const systemPrompt = await readStoredSystemPrompt();
  const systemPromptSha256 = systemPrompt
    ? createHash("sha256").update(systemPrompt, "utf8").digest("hex")
    : null;

  const caseResults = await evaluateTurns(cases, executed.turns, { judge });

  const metadata: BookingRunMetadata = {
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
    booking: {
      calendars: executed.calendars,
      timezone: executed.timezone,
      contact: {
        id: executed.contact.id,
        name: executed.contact.name,
        email: maskEmail(executed.contact.email),
      },
      skill: executed.skill,
      systemPromptSha256,
      temperature: EVAL_TEMPERATURE,
    },
    providers: providers.map((p) => ({ provider: p.provider, model: p.model })),
    server: {
      mode: `inbound:${inboundMode()}`,
      note: "Latency = per-step webhook to agent reply; appointments read back from HighLevel after each case.",
    },
    cli: { argv: process.argv.slice(2) },
  };

  const results: BookingRunResults = {
    schemaVersion: 1,
    metadata,
    providers: groupByProvider(caseResults).map(aggregateProvider),
    cases: caseResults,
    failures: buildFailures(caseResults),
    invariants: computeInvariants(caseResults),
    categoryBreakdown: computeCategoryBreakdown(caseResults),
    judgeCoverage: computeJudgeCoverage(caseResults),
    criterionBreakdown: computeCriterionBreakdown(caseResults),
    judgeCalibrationVerified: process.env.EVAL_BOOKING_JUDGE_CALIBRATION_OK === "1" ? true : undefined,
  };

  const { dir } = writeRunArtifacts({ results });
  printSummary(results, dir);

  const infra = results.providers.reduce((n, p) => n + p.totals.infraErrors, 0);
  if (infra > 0) {
    console.error(`\n${infra} infra error(s): excluded from quality metrics, see the Infra errors section of the report.`);
    return 1;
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