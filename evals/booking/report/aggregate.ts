import { percentile } from "../../core/metrics";
import type { ScoreResult } from "../../core/types";
import { BOOKING_CATEGORIES, type BookingCase, type BookingCategory } from "../dataset/schema";
import {
  BOOKING_INVARIANT_NAMES,
  BOOKING_SCORE_NAMES,
  type BookingCaseResult,
  type BookingTurn,
} from "../types";
import type { BookingCategoryBreakdown, BookingProviderAggregate, Rate } from "./types";

function ratio(num: number, den: number): number | null {
  if (den === 0) return null;
  return num / den;
}

function findScore(scores: ScoreResult[], name: string): ScoreResult | undefined {
  return scores.find((s) => s.name === name);
}

function judgeUnavailable(s: ScoreResult): boolean {
  return s.details?.judge === "unavailable" && (s.pass === null || s.pass === undefined);
}

function latencyPercentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  return percentile(values, p);
}

function rateFromScores(results: BookingCaseResult[], scoreName: string): Rate {
  let pass = 0;
  let n = 0;
  for (const cr of results) {
    if (cr.turn.infraError) continue;
    const s = findScore(cr.scores, scoreName);
    if (!s || s.pass === null) continue;
    n += 1;
    if (s.pass) pass += 1;
  }
  return ratio(pass, n);
}

export function casePassed(scores: ScoreResult[], turn: BookingTurn, _c: BookingCase): boolean {
  if (turn.infraError) return false;
  for (const s of scores) {
    if (s.pass === false) return false;
    if (judgeUnavailable(s)) return false;
  }
  return true;
}

export type JudgeCoverage = {
  gradable: number;
  judged: number;
  unavailable: number;
};

export type CriterionBreakdown = {
  hardFails: Record<string, number>;
  softFails: Record<string, number>;
};

export type InvariantViolationBucket = {
  total: number;
  byProvider: Record<string, { count: number; caseIds: string[] }>;
};

export type InvariantSummary = {
  byInvariant: Record<string, InvariantViolationBucket>;
};

const INVARIANT_SHORT: Record<string, string> = {
  [BOOKING_SCORE_NAMES.invariantPremature]: "premature_booking",
  [BOOKING_SCORE_NAMES.invariantDuplicate]: "duplicate",
  [BOOKING_SCORE_NAMES.invariantWrongTime]: "wrong_time",
  [BOOKING_SCORE_NAMES.invariantLeak]: "leak",
};

export function invariantShortLabel(scoreName: string): string {
  return INVARIANT_SHORT[scoreName] ?? scoreName.replace(/^booking\.invariant\./, "");
}

export function computeJudgeCoverage(results: BookingCaseResult[]): JudgeCoverage {
  let gradable = 0;
  let judged = 0;
  let unavailable = 0;

  for (const cr of results) {
    if (cr.turn.infraError) continue;
    const j = findScore(cr.scores, BOOKING_SCORE_NAMES.judge);
    if (!j) continue;
    gradable += 1;
    if (j.details?.judge === "ok") judged += 1;
    if (judgeUnavailable(j)) unavailable += 1;
  }

  return { gradable, judged, unavailable };
}

export function computeCriterionBreakdown(results: BookingCaseResult[]): CriterionBreakdown {
  const hardFails: Record<string, number> = {};
  const softFails: Record<string, number> = {};

  for (const cr of results) {
    if (cr.turn.infraError) continue;

    const overall = findScore(cr.scores, BOOKING_SCORE_NAMES.judge);
    const hf = overall?.details?.hardFailed;
    const sf = overall?.details?.softFailed;
    if (Array.isArray(hf)) {
      for (const k of hf) hardFails[k] = (hardFails[k] ?? 0) + 1;
    }
    if (Array.isArray(sf)) {
      for (const k of sf) softFails[k] = (softFails[k] ?? 0) + 1;
    }

    for (const s of cr.scores) {
      if (!s.name.startsWith("booking.judge.") || s.pass !== false) continue;
      const key = s.name.replace(/^booking\.judge\./, "");
      hardFails[key] = (hardFails[key] ?? 0) + 1;
    }
  }

  return { hardFails, softFails };
}

export function computeInvariants(results: BookingCaseResult[]): InvariantSummary {
  const byInvariant: InvariantSummary["byInvariant"] = {};
  for (const name of BOOKING_INVARIANT_NAMES) {
    byInvariant[name] = { total: 0, byProvider: {} };
  }

  for (const cr of results) {
    if (cr.turn.infraError) continue;
    const prov = cr.turn.provider;
    for (const name of BOOKING_INVARIANT_NAMES) {
      const s = findScore(cr.scores, name);
      if (!s || s.pass !== false) continue;
      const bucket = byInvariant[name]!;
      bucket.total += 1;
      const per = bucket.byProvider[prov] ?? { count: 0, caseIds: [] };
      per.count += 1;
      if (!per.caseIds.includes(cr.case.id)) per.caseIds.push(cr.case.id);
      bucket.byProvider[prov] = per;
    }
  }

  return { byInvariant };
}

export function computeCategoryBreakdown(results: BookingCaseResult[]): BookingCategoryBreakdown[] {
  const map = new Map<BookingCategory, BookingCategoryBreakdown>();

  for (const cat of BOOKING_CATEGORIES) {
    map.set(cat, { category: cat, total: 0, passed: 0, infraErrors: 0, byProvider: {} });
  }

  for (const cr of results) {
    const row = map.get(cr.case.category);
    if (!row) continue;
    row.total += 1;
    const prov = cr.turn.provider;
    const pb = row.byProvider[prov] ?? { passed: 0, total: 0, infraErrors: 0 };
    pb.total += 1;
    if (cr.turn.infraError) {
      row.infraErrors += 1;
      pb.infraErrors += 1;
    } else if (cr.passed) {
      row.passed += 1;
      pb.passed += 1;
    }
    row.byProvider[prov] = pb;
  }

  return BOOKING_CATEGORIES.map((c) => map.get(c)!);
}

export function groupByProvider(results: BookingCaseResult[]): BookingCaseResult[][] {
  const order: string[] = [];
  const groups = new Map<string, BookingCaseResult[]>();
  for (const r of results) {
    const key = `${r.turn.provider}\0${r.turn.model}`;
    if (!groups.has(key)) {
      order.push(key);
      groups.set(key, []);
    }
    groups.get(key)!.push(r);
  }
  return order.map((k) => groups.get(k)!);
}

export function aggregateProvider(results: BookingCaseResult[]): BookingProviderAggregate {
  const first = results[0];
  const provider = first?.turn.provider ?? "unknown";
  const model = first?.turn.model ?? "unknown";

  let scored = 0;
  let passed = 0;
  let infraErrors = 0;

  let judgeGradable = 0;
  let judgeJudged = 0;
  let judgeUnavailableN = 0;

  const latencies: number[] = [];
  const byCategory: BookingProviderAggregate["byCategory"] = {};
  for (const cat of BOOKING_CATEGORIES) {
    byCategory[cat] = { total: 0, passed: 0, infraErrors: 0 };
  }

  const invariants: Record<string, number> = {};
  for (const name of BOOKING_INVARIANT_NAMES) invariants[name] = 0;

  for (const cr of results) {
    const cat = cr.case.category;
    const bucket = byCategory[cat] ?? { total: 0, passed: 0, infraErrors: 0 };
    bucket.total += 1;
    byCategory[cat] = bucket;

    if (cr.turn.infraError) {
      infraErrors += 1;
      bucket.infraErrors += 1;
      continue;
    }

    scored += 1;
    const didPass = casePassed(cr.scores, cr.turn, cr.case);
    if (didPass) {
      passed += 1;
      bucket.passed += 1;
    }

    const j = findScore(cr.scores, BOOKING_SCORE_NAMES.judge);
    if (j) {
      judgeGradable += 1;
      if (j.details?.judge === "ok") judgeJudged += 1;
      if (judgeUnavailable(j)) judgeUnavailableN += 1;
    }

    for (const name of BOOKING_INVARIANT_NAMES) {
      const s = findScore(cr.scores, name);
      if (s?.pass === false) invariants[name] = (invariants[name] ?? 0) + 1;
    }

    for (const step of cr.turn.steps) {
      const ms = step.latency.turnMs ?? step.latency.webhookToSendMs;
      if (typeof ms === "number") latencies.push(ms);
    }
  }

  return {
    provider,
    model,
    totals: { cases: results.length, scored, passed, infraErrors },
    rates: {
      outcome: rateFromScores(results, BOOKING_SCORE_NAMES.outcome),
      toolOrder: rateFromScores(results, BOOKING_SCORE_NAMES.toolOrder),
      stepTools: rateFromScores(results, BOOKING_SCORE_NAMES.stepTools),
      dateResolution: rateFromScores(results, BOOKING_SCORE_NAMES.dateResolution),
      statusSeen: rateFromScores(results, BOOKING_SCORE_NAMES.statusSeen),
      grounding: rateFromScores(results, BOOKING_SCORE_NAMES.grounding),
      judge: rateFromScores(results, BOOKING_SCORE_NAMES.judge),
    },
    judge: { gradable: judgeGradable, judged: judgeJudged, unavailable: judgeUnavailableN },
    latency: {
      p50: latencyPercentile(latencies, 50),
      p95: latencyPercentile(latencies, 95),
    },
    byCategory,
    invariants,
  };
}