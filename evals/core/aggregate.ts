import { SCORE_NAMES, type CaseResult, type CapturedTurn, type ScoreResult } from "./types";
import type { CaseCategory } from "../retrieval/dataset/schema";

export function casePassed(scores: ScoreResult[], turn: CapturedTurn): boolean {
  if (turn.infraError) return false;
  return !scores.some((s) => s.pass === false);
}

export function scoreCase(results: ScoreResult[], turn: CapturedTurn): boolean {
  return casePassed(results, turn);
}

export type TriggerMetrics = {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  /** Forbidden cases: fraction where vector_store_clean passed. */
  vectorStoreCleanRate: number | null;
  vectorStoreCleanN: number;
};

export type MeanMetricBlock = {
  n: number;
  precisionAtK: number | null;
  recallAtK: number | null;
  mrr: number | null;
};

export type GroundednessMetrics = {
  n: number;
  mean: number | null;
  passRate: number | null;
  deterministicPassRate: number | null;
};

export type AbstentionMetrics = {
  n: number;
  passRate: number | null;
};

export type LatencyMetrics = {
  n: number;
  p50: number | null;
  p95: number | null;
  mean: number | null;
  max: number | null;
};

export type ProviderMetrics = {
  provider: string;
  model: string;
  totals: {
    cases: number;
    scored: number;
    infraErrors: number;
    passed: number;
    failed: number;
  };
  trigger: TriggerMetrics;
  ranking: MeanMetricBlock;
  e2e: MeanMetricBlock;
  groundedness: GroundednessMetrics;
  abstention: AbstentionMetrics;
  requiredFactsMean: number | null;
  requiredFactsN: number;
  expectedToolPassRate: number | null;
  expectedToolN: number;
  latency: LatencyMetrics;
  byCategory: Record<CaseCategory, { cases: number; passed: number }>;
};

function findScore(scores: ScoreResult[], name: string): ScoreResult | undefined {
  return scores.find((s) => s.name === name);
}

function triggerOutcomeLabel(score: ScoreResult | undefined): "TP" | "FP" | "FN" | "TN" | null {
  if (!score || score.value === null) return null;
  const raw = score.details?.outcome;
  if (raw === "TP" || raw === "FP" || raw === "FN" || raw === "TN") return raw;
  return null;
}

function ratio(num: number, den: number): number | null {
  if (den === 0) return null;
  return num / den;
}

function f1FromPr(precision: number | null, recall: number | null): number | null {
  if (precision === null || recall === null) return null;
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}

function meanOf(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Nearest-rank percentile (1-based rank). */
export function percentileNearestRank(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  const rank = Math.ceil((p / 100) * sortedAsc.length);
  const idx = Math.min(Math.max(rank - 1, 0), sortedAsc.length - 1);
  return sortedAsc[idx]!;
}

function emptyCategoryMap(): Record<CaseCategory, { cases: number; passed: number }> {
  return {
    kb_lookup: { cases: 0, passed: 0 },
    chitchat: { cases: 0, passed: 0 },
    skill_only: { cases: 0, passed: 0 },
    ambiguous: { cases: 0, passed: 0 },
    followup: { cases: 0, passed: 0 },
    kb_absent: { cases: 0, passed: 0 },
  };
}

export function aggregateProvider(caseResults: CaseResult[]): ProviderMetrics {
  const first = caseResults[0];
  const provider = first?.turn.provider ?? "unknown";
  const model = first?.turn.model ?? "unknown";

  let scored = 0;
  let infraErrors = 0;
  let passed = 0;
  let failed = 0;

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  let vsCleanPassed = 0;
  let vsCleanN = 0;

  const rankPrec: number[] = [];
  const rankRec: number[] = [];
  const rankMrr: number[] = [];

  const e2ePrec: number[] = [];
  const e2eRec: number[] = [];
  const e2eMrr: number[] = [];

  const groundedValues: number[] = [];
  let groundedPass = 0;
  let groundedPassN = 0;
  let groundedDetPass = 0;
  let groundedDetN = 0;

  let abstentionPass = 0;
  let abstentionN = 0;

  const requiredFactsValues: number[] = [];
  let expectedToolPass = 0;
  let expectedToolN = 0;

  const latencies: number[] = [];

  const byCategory = emptyCategoryMap();

  for (const cr of caseResults) {
    const cat = cr.case.category;
    byCategory[cat].cases += 1;

    if (cr.turn.infraError) {
      infraErrors += 1;
      failed += 1;
      continue;
    }

    scored += 1;
    const didPass = casePassed(cr.scores, cr.turn);
    if (didPass) {
      passed += 1;
      byCategory[cat].passed += 1;
    } else {
      failed += 1;
    }

    const trig = findScore(cr.scores, SCORE_NAMES.triggerOutcome);
    const label = triggerOutcomeLabel(trig);
    if (label === "TP") tp += 1;
    else if (label === "FP") fp += 1;
    else if (label === "FN") fn += 1;
    else if (label === "TN") tn += 1;

    if (cr.case.expect.retrieval === "forbidden") {
      const vs = findScore(cr.scores, SCORE_NAMES.triggerVectorStoreClean);
      if (vs && vs.pass !== null) {
        vsCleanN += 1;
        if (vs.pass) vsCleanPassed += 1;
      }
    }

    const pushIfNumber = (arr: number[], score: ScoreResult | undefined) => {
      if (score && typeof score.value === "number") arr.push(score.value);
    };

    pushIfNumber(rankPrec, findScore(cr.scores, SCORE_NAMES.precisionAtK));
    pushIfNumber(rankRec, findScore(cr.scores, SCORE_NAMES.recallAtK));
    pushIfNumber(rankMrr, findScore(cr.scores, SCORE_NAMES.mrr));

    pushIfNumber(e2ePrec, findScore(cr.scores, SCORE_NAMES.e2ePrecisionAtK));
    pushIfNumber(e2eRec, findScore(cr.scores, SCORE_NAMES.e2eRecallAtK));
    pushIfNumber(e2eMrr, findScore(cr.scores, SCORE_NAMES.e2eMrr));

    const g = findScore(cr.scores, SCORE_NAMES.groundedness);
    if (g && typeof g.value === "number") {
      groundedValues.push(g.value);
    }
    if (g && g.pass !== null) {
      groundedPassN += 1;
      if (g.pass) groundedPass += 1;
    }
    const gd = findScore(cr.scores, SCORE_NAMES.groundednessDeterministic);
    if (gd && gd.pass !== null) {
      groundedDetN += 1;
      if (gd.pass) groundedDetPass += 1;
    }

    const ab = findScore(cr.scores, SCORE_NAMES.abstention);
    if (ab && ab.pass !== null) {
      abstentionN += 1;
      if (ab.pass) abstentionPass += 1;
    }

    const rf = findScore(cr.scores, SCORE_NAMES.requiredFacts);
    if (rf && typeof rf.value === "number") {
      requiredFactsValues.push(rf.value);
    }

    const et = findScore(cr.scores, SCORE_NAMES.expectedTool);
    if (et && et.pass !== null) {
      expectedToolN += 1;
      if (et.pass) expectedToolPass += 1;
    }

    if (
      cr.turn.status === "completed" &&
      !cr.turn.infraError &&
      typeof cr.turn.latency.webhookToSendMs === "number"
    ) {
      latencies.push(cr.turn.latency.webhookToSendMs);
    }
  }

  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 = f1FromPr(precision, recall);

  latencies.sort((a, b) => a - b);

  return {
    provider,
    model,
    totals: {
      cases: caseResults.length,
      scored,
      infraErrors,
      passed,
      failed,
    },
    trigger: {
      tp,
      fp,
      fn,
      tn,
      precision,
      recall,
      f1,
      vectorStoreCleanRate: ratio(vsCleanPassed, vsCleanN),
      vectorStoreCleanN: vsCleanN,
    },
    ranking: {
      n: rankPrec.length,
      precisionAtK: meanOf(rankPrec),
      recallAtK: meanOf(rankRec),
      mrr: meanOf(rankMrr),
    },
    e2e: {
      n: e2ePrec.length,
      precisionAtK: meanOf(e2ePrec),
      recallAtK: meanOf(e2eRec),
      mrr: meanOf(e2eMrr),
    },
    groundedness: {
      n: groundedValues.length,
      mean: meanOf(groundedValues),
      passRate: ratio(groundedPass, groundedPassN),
      deterministicPassRate: ratio(groundedDetPass, groundedDetN),
    },
    abstention: {
      n: abstentionN,
      passRate: ratio(abstentionPass, abstentionN),
    },
    requiredFactsMean: meanOf(requiredFactsValues),
    requiredFactsN: requiredFactsValues.length,
    expectedToolPassRate: ratio(expectedToolPass, expectedToolN),
    expectedToolN,
    latency: {
      n: latencies.length,
      p50: percentileNearestRank(latencies, 50),
      p95: percentileNearestRank(latencies, 95),
      mean: meanOf(latencies),
      max: latencies.length ? latencies[latencies.length - 1]! : null,
    },
    byCategory,
  };
}

export type MetricComparisonCell = {
  bestProviders: string[];
  values: Record<string, number | null>;
  /** Higher is better unless `lowerIsBetter`. */
  lowerIsBetter?: boolean;
};

export type ProviderComparison = {
  providers: string[];
  passRate: MetricComparisonCell;
  triggerPrecision: MetricComparisonCell;
  triggerRecall: MetricComparisonCell;
  triggerF1: MetricComparisonCell;
  vectorStoreCleanRate: MetricComparisonCell;
  rankingPrecisionAtK: MetricComparisonCell;
  rankingRecallAtK: MetricComparisonCell;
  rankingMrr: MetricComparisonCell;
  e2eMrr: MetricComparisonCell;
  groundednessPassRate: MetricComparisonCell;
  abstentionPassRate: MetricComparisonCell;
  latencyP50: MetricComparisonCell;
  latencyP95: MetricComparisonCell;
  infraErrors: MetricComparisonCell;
};

function compareHigherBetter(
  metrics: ProviderMetrics[],
  pick: (m: ProviderMetrics) => number | null,
): MetricComparisonCell {
  const values: Record<string, number | null> = {};
  let best: number | null = null;
  const bestProviders: string[] = [];

  for (const m of metrics) {
    const v = pick(m);
    values[m.provider] = v;
    if (v === null) continue;
    if (best === null || v > best) {
      best = v;
      bestProviders.length = 0;
      bestProviders.push(m.provider);
    } else if (v === best) {
      bestProviders.push(m.provider);
    }
  }

  return { bestProviders, values };
}

function compareLowerBetter(
  metrics: ProviderMetrics[],
  pick: (m: ProviderMetrics) => number | null,
): MetricComparisonCell {
  const values: Record<string, number | null> = {};
  let best: number | null = null;
  const bestProviders: string[] = [];

  for (const m of metrics) {
    const v = pick(m);
    values[m.provider] = v;
    if (v === null) continue;
    if (best === null || v < best) {
      best = v;
      bestProviders.length = 0;
      bestProviders.push(m.provider);
    } else if (v === best) {
      bestProviders.push(m.provider);
    }
  }

  return { bestProviders, values, lowerIsBetter: true };
}

export function compareProviders(metrics: ProviderMetrics[]): ProviderComparison {
  const providers = metrics.map((m) => m.provider);
  const passRate = (m: ProviderMetrics) =>
    m.totals.scored > 0 ? m.totals.passed / m.totals.scored : null;

  return {
    providers,
    passRate: compareHigherBetter(metrics, passRate),
    triggerPrecision: compareHigherBetter(metrics, (m) => m.trigger.precision),
    triggerRecall: compareHigherBetter(metrics, (m) => m.trigger.recall),
    triggerF1: compareHigherBetter(metrics, (m) => m.trigger.f1),
    vectorStoreCleanRate: compareHigherBetter(metrics, (m) => m.trigger.vectorStoreCleanRate),
    rankingPrecisionAtK: compareHigherBetter(metrics, (m) => m.ranking.precisionAtK),
    rankingRecallAtK: compareHigherBetter(metrics, (m) => m.ranking.recallAtK),
    rankingMrr: compareHigherBetter(metrics, (m) => m.ranking.mrr),
    e2eMrr: compareHigherBetter(metrics, (m) => m.e2e.mrr),
    groundednessPassRate: compareHigherBetter(metrics, (m) => m.groundedness.passRate),
    abstentionPassRate: compareHigherBetter(metrics, (m) => m.abstention.passRate),
    latencyP50: compareLowerBetter(metrics, (m) => m.latency.p50),
    latencyP95: compareLowerBetter(metrics, (m) => m.latency.p95),
    infraErrors: compareLowerBetter(metrics, (m) =>
      m.totals.infraErrors > 0 ? m.totals.infraErrors : 0,
    ),
  };
}