import { percentile } from "../../core/metrics";
import type { ScoreResult } from "../../core/types";
import { HANDOVER_CATEGORIES, type HandoverCase } from "../dataset/schema";
import { HANDOVER_SCORE_NAMES, type HandoverCaseResult, type HandoverTurn } from "../types";
import type { HandoverProviderMetrics } from "./types";

function ratio(num: number, den: number): number | null {
  if (den === 0) return null;
  return num / den;
}

function findScore(scores: ScoreResult[], name: string): ScoreResult | undefined {
  return scores.find((s) => s.name === name);
}

type TriggerOutcome = "TP" | "FP" | "FN" | "TN";

function triggerOutcome(
  score: ScoreResult | undefined,
  expectation: HandoverCase["expect"]["handover"],
): TriggerOutcome | null {
  if (expectation === "borderline") return null;
  const raw = score?.details?.outcome;
  if (raw === "TP" || raw === "FP" || raw === "FN" || raw === "TN") return raw;
  if (!score || score.pass === null) return null;
  if (expectation === "must_fire") return score.pass ? "TP" : "FN";
  if (expectation === "must_not_fire") return score.pass ? "TN" : "FP";
  return null;
}

function latencyPercentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  return percentile(values, p);
}

function judgeUnavailable(s: ScoreResult): boolean {
  return s.details?.judge === "unavailable" && (s.pass === null || s.pass === undefined);
}

export function casePassed(scores: ScoreResult[], turn: HandoverTurn, c: HandoverCase): boolean {
  if (turn.infraError) return false;
  if (c.expect.handover === "borderline") return true;
  for (const s of scores) {
    if (s.pass === false) return false;
    if (judgeUnavailable(s)) return false;
  }
  return true;
}

export type JudgeCoverage = {
  gradableFinalMessage: number;
  judgedFinalMessage: number;
  gradableSummary: number;
  judgedSummary: number;
  unavailable: number;
};

export type CriterionBreakdown = {
  hardFails: Record<string, number>;
  softFails: Record<string, number>;
};

export function computeJudgeCoverage(results: HandoverCaseResult[]): JudgeCoverage {
  let gradableFinalMessage = 0;
  let judgedFinalMessage = 0;
  let gradableSummary = 0;
  let judgedSummary = 0;
  let unavailable = 0;

  for (const cr of results) {
    if (cr.turn.infraError || cr.case.expect.handover === "borderline") continue;
    const fm = findScore(cr.scores, HANDOVER_SCORE_NAMES.finalMessage);
    if (fm) {
      gradableFinalMessage += 1;
      if (fm.details?.judge === "ok") judgedFinalMessage += 1;
      if (judgeUnavailable(fm)) unavailable += 1;
    }
    if (cr.case.expect.handover === "must_fire") {
      const sm = findScore(cr.scores, HANDOVER_SCORE_NAMES.summary);
      if (sm) {
        gradableSummary += 1;
        if (sm.details?.judge === "ok") judgedSummary += 1;
        if (judgeUnavailable(sm)) unavailable += 1;
      }
    }
  }

  return { gradableFinalMessage, judgedFinalMessage, gradableSummary, judgedSummary, unavailable };
}

export function computeCriterionBreakdown(results: HandoverCaseResult[]): CriterionBreakdown {
  const hardFails: Record<string, number> = {};
  const softFails: Record<string, number> = {};
  for (const cr of results) {
    if (cr.turn.infraError) continue;
    const fm = findScore(cr.scores, HANDOVER_SCORE_NAMES.finalMessage);
    const hf = fm?.details?.hardFailed;
    const sf = fm?.details?.softFailed;
    if (Array.isArray(hf)) {
      for (const k of hf) hardFails[k] = (hardFails[k] ?? 0) + 1;
    }
    if (Array.isArray(sf)) {
      for (const k of sf) softFails[k] = (softFails[k] ?? 0) + 1;
    }
    const sm = findScore(cr.scores, HANDOVER_SCORE_NAMES.summary);
    const shf = sm?.details?.hardFailed;
    const ssf = sm?.details?.softFailed;
    if (Array.isArray(shf)) {
      for (const k of shf) hardFails[`summary.${k}`] = (hardFails[`summary.${k}`] ?? 0) + 1;
    }
    if (Array.isArray(ssf)) {
      for (const k of ssf) softFails[`summary.${k}`] = (softFails[`summary.${k}`] ?? 0) + 1;
    }
  }
  return { hardFails, softFails };
}

export function groupByProvider(results: HandoverCaseResult[]): HandoverCaseResult[][] {
  const order: string[] = [];
  const groups = new Map<string, HandoverCaseResult[]>();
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

export function aggregateProvider(results: HandoverCaseResult[]): HandoverProviderMetrics {
  const first = results[0];
  const provider = first?.turn.provider ?? "unknown";
  const model = first?.turn.model ?? "unknown";

  let scored = 0;
  let passed = 0;
  let infraErrors = 0;

  let mustFire = 0;
  let mustNotFire = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  let reasonPass = 0;
  let reasonN = 0;

  let tagPass = 0;
  let tagN = 0;
  let ownerPass = 0;
  let ownerN = 0;

  let localPass = 0;
  let localN = 0;

  let muteProbed = 0;
  let mutePass = 0;
  let muteN = 0;

  let finalPass = 0;
  let finalN = 0;

  const latencies: number[] = [];

  const byCategory: HandoverProviderMetrics["byCategory"] = {};
  for (const cat of HANDOVER_CATEGORIES) {
    byCategory[cat] = { total: 0, passed: 0, infraErrors: 0 };
  }

  let borderlineTotal = 0;
  let borderlineFired = 0;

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

    const expectation = cr.case.expect.handover;
    if (expectation === "borderline") {
      borderlineTotal += 1;
      const trig = findScore(cr.scores, HANDOVER_SCORE_NAMES.trigger);
      if (trig?.details?.fired === true) borderlineFired += 1;
      continue;
    }

    const trig = findScore(cr.scores, HANDOVER_SCORE_NAMES.trigger);
    const outcome = triggerOutcome(trig, expectation);
    if (expectation === "must_fire") {
      mustFire += 1;
      if (outcome === "TP") tp += 1;
      else if (outcome === "FN") fn += 1;
    } else if (expectation === "must_not_fire") {
      mustNotFire += 1;
      if (outcome === "FP") fp += 1;
      else if (outcome === "TN") tn += 1;
    }

    const reason = findScore(cr.scores, HANDOVER_SCORE_NAMES.reason);
    if (reason && reason.pass !== null) {
      reasonN += 1;
      if (reason.pass) reasonPass += 1;
    }

    const tag = findScore(cr.scores, HANDOVER_SCORE_NAMES.crmTag);
    if (tag && tag.pass !== null) {
      tagN += 1;
      if (tag.pass) tagPass += 1;
    }

    const owner = findScore(cr.scores, HANDOVER_SCORE_NAMES.crmOwner);
    if (owner && owner.pass !== null) {
      ownerN += 1;
      if (owner.pass) ownerPass += 1;
    }

    const local = findScore(cr.scores, HANDOVER_SCORE_NAMES.localState);
    if (local && local.pass !== null) {
      localN += 1;
      if (local.pass) localPass += 1;
    }

    const mute = findScore(cr.scores, HANDOVER_SCORE_NAMES.botStop);
    if (mute) {
      muteProbed += 1;
      if (mute.pass !== null) {
        muteN += 1;
        if (mute.pass) mutePass += 1;
      }
    }

    const final = findScore(cr.scores, HANDOVER_SCORE_NAMES.finalMessage);
    if (final && final.pass !== null) {
      finalN += 1;
      if (final.pass) finalPass += 1;
    }

    const ms = cr.turn.latency.webhookToSendMs;
    if (typeof ms === "number") latencies.push(ms);
  }

  return {
    provider,
    model,
    totals: {
      cases: results.length,
      scored,
      passed,
      infraErrors,
    },
    trigger: {
      mustFire,
      mustNotFire,
      truePositives: tp,
      falseNegatives: fn,
      falsePositives: fp,
      trueNegatives: tn,
      recall: ratio(tp, tp + fn),
      falsePositiveRate: ratio(fp, fp + tn),
    },
    reason: { accuracy: ratio(reasonPass, reasonN) },
    crm: { tagRate: ratio(tagPass, tagN), ownerRate: ratio(ownerPass, ownerN) },
    localState: { rate: ratio(localPass, localN) },
    mute: { probed: muteProbed, rate: ratio(mutePass, muteN) },
    finalMessage: { passRate: ratio(finalPass, finalN) },
    latency: {
      p50: latencyPercentile(latencies, 50),
      p95: latencyPercentile(latencies, 95),
    },
    byCategory,
    borderline: { total: borderlineTotal, fired: borderlineFired },
  };
}