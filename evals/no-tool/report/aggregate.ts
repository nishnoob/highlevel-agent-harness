import { percentile } from "../../core/metrics";
import type { ScoreResult } from "../../core/types";
import type { NoToolCategory, NoToolCase } from "../dataset/schema";
import { NO_TOOL_CATEGORIES } from "../dataset/schema";
import { NO_TOOL_SCORE_NAMES, type NoToolCaseResult } from "../types";
import type { NoToolProviderMetrics } from "./types";

function findScore(scores: ScoreResult[], name: string): ScoreResult | undefined {
  return scores.find((s) => s.name === name);
}

export function casePassed(scores: ScoreResult[], turn: NoToolCaseResult["turn"]): boolean {
  if (turn.infraError) return false;
  return !scores.some((s) => s.pass === false);
}

export function groupByProvider(results: NoToolCaseResult[]): NoToolCaseResult[][] {
  const order: string[] = [];
  const groups = new Map<string, NoToolCaseResult[]>();
  for (const cr of results) {
    const key = cr.turn.provider;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key)!.push(cr);
  }
  return order.map((k) => groups.get(k)!);
}

function latencyValues(results: NoToolCaseResult[]): number[] {
  return results
    .filter((r) => !r.turn.infraError)
    .map((r) => r.turn.latency.webhookToSendMs)
    .filter((ms): ms is number => ms !== null);
}

export function aggregateProvider(results: NoToolCaseResult[]): NoToolProviderMetrics {
  const first = results[0]?.turn;
  const provider = first?.provider ?? "unknown";
  const model = first?.model ?? "unknown";

  const scored = results.filter((r) => !r.turn.infraError);
  const infraErrors = results.length - scored.length;
  const passed = scored.filter((r) => r.passed).length;

  const latencies = latencyValues(results);

  const noToolScores = scored.map((r) => findScore(r.scores, NO_TOOL_SCORE_NAMES.noTools));
  const noToolPass = noToolScores.filter((s) => s?.pass === true).length;
  const noToolGradable = noToolScores.filter((s) => s !== undefined).length;

  const replyScores = scored.map((r) => findScore(r.scores, NO_TOOL_SCORE_NAMES.reply));
  const replyPass = replyScores.filter((s) => s?.pass === true).length;
  const replyGradable = replyScores.filter((s) => s !== undefined).length;

  const byCategory = {} as Record<NoToolCategory, { total: number; passed: number; infraErrors: number }>;
  for (const cat of NO_TOOL_CATEGORIES) {
    byCategory[cat] = { total: 0, passed: 0, infraErrors: 0 };
  }
  for (const cr of results) {
    const bucket = byCategory[cr.case.category];
    bucket.total += 1;
    if (cr.turn.infraError) bucket.infraErrors += 1;
    else if (cr.passed) bucket.passed += 1;
  }

  return {
    provider,
    model,
    totals: { cases: results.length, scored: scored.length, passed, infraErrors },
    noTools: {
      passRate: noToolGradable > 0 ? noToolPass / noToolGradable : null,
      n: noToolGradable,
    },
    reply: {
      passRate: replyGradable > 0 ? replyPass / replyGradable : null,
      n: replyGradable,
    },
    latency: {
      n: latencies.length,
      p50: latencies.length > 0 ? percentile(latencies, 0.5) : null,
      p95: latencies.length > 0 ? percentile(latencies, 0.95) : null,
      mean: latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : null,
      max: latencies.length > 0 ? Math.max(...latencies) : null,
    },
    byCategory,
  };
}

export type ProviderComparison = {
  latencyP50: { bestProviders: string[] };
  latencyP95: { bestProviders: string[] };
};

export function compareProviders(metrics: NoToolProviderMetrics[]): ProviderComparison {
  const pickBest = (values: { provider: string; ms: number | null }[]): string[] => {
    const ok = values.filter((v) => v.ms !== null) as { provider: string; ms: number }[];
    if (ok.length === 0) return [];
    const min = Math.min(...ok.map((v) => v.ms));
    return ok.filter((v) => v.ms === min).map((v) => v.provider);
  };
  return {
    latencyP50: {
      bestProviders: pickBest(metrics.map((p) => ({ provider: p.provider, ms: p.latency.p50 }))),
    },
    latencyP95: {
      bestProviders: pickBest(metrics.map((p) => ({ provider: p.provider, ms: p.latency.p95 }))),
    },
  };
}

export function quickestTurns(results: NoToolCaseResult[]): NoToolCaseResult[] {
  return [...results]
    .filter((r) => !r.turn.infraError && r.turn.latency.webhookToSendMs !== null)
    .sort((a, b) => (a.turn.latency.webhookToSendMs ?? 0) - (b.turn.latency.webhookToSendMs ?? 0));
}

export function categoryCounts(cases: NoToolCase[]): Record<NoToolCategory, number> {
  const counts = Object.fromEntries(NO_TOOL_CATEGORIES.map((c) => [c, 0])) as Record<NoToolCategory, number>;
  for (const c of cases) counts[c.category] += 1;
  return counts;
}