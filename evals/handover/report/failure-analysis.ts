import type { ScoreResult } from "../../core/types";
import { HANDOVER_SCORE_NAMES, type HandoverCaseResult } from "../types";
import type { HandoverFailure } from "./types";

function categoryOrder(a: string, b: string): number {
  return a.localeCompare(b);
}

function sortFailures(failures: HandoverFailure[]): HandoverFailure[] {
  return [...failures].sort(
    (a, b) =>
      a.provider.localeCompare(b.provider) ||
      categoryOrder(a.category, b.category) ||
      a.caseId.localeCompare(b.caseId) ||
      a.score.localeCompare(b.score),
  );
}

export function buildFailures(results: HandoverCaseResult[]): HandoverFailure[] {
  const failures: HandoverFailure[] = [];

  for (const cr of results) {
    if (cr.turn.infraError) continue;
    if (cr.case.expect.handover === "borderline") continue;

    for (const score of cr.scores) {
      if (score.pass !== false) continue;
      failures.push({
        caseId: cr.case.id,
        provider: cr.turn.provider,
        model: cr.turn.model,
        category: cr.case.category,
        score: score.name,
        reason: score.reason,
      });
    }
  }

  return sortFailures(failures);
}

function groupBy<T>(items: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const arr = m.get(k) ?? [];
    arr.push(item);
    m.set(k, arr);
  }
  return m;
}

function failByCaseProvider(results: HandoverCaseResult[]): Map<string, HandoverCaseResult> {
  const m = new Map<string, HandoverCaseResult>();
  for (const cr of results) m.set(`${cr.case.id}\0${cr.turn.provider}`, cr);
  return m;
}

function crmTagMismatch(cr: HandoverCaseResult): boolean {
  const hc = cr.turn.handoverCall;
  if (!hc || hc.tagAdded !== true) return false;
  const expected = cr.turn.expectedCrm.tag;
  if (!expected) return false;
  const tags = cr.turn.crmAfter?.tags ?? [];
  return !tags.includes(expected);
}

export function analyzeFailures(failures: HandoverFailure[], results: HandoverCaseResult[]): string[] {
  const lines: string[] = [];
  if (failures.length === 0) {
    lines.push("No quality failures recorded.");
    return lines;
  }

  const byCase = groupBy(failures, (f) => f.caseId);
  const providers = [...new Set(results.map((r) => r.turn.provider))];
  const providerSet = new Set(providers);

  const allProviderMisses: string[] = [];
  for (const [caseId, fails] of byCase) {
    const provFailed = new Set(fails.map((f) => f.provider));
    if (providerSet.size > 0 && [...providerSet].every((p) => provFailed.has(p))) {
      allProviderMisses.push(caseId);
    }
  }
  if (allProviderMisses.length > 0) {
    lines.push(
      `All providers missed: ${allProviderMisses.slice(0, 12).join(", ")}${allProviderMisses.length > 12 ? ` (+${allProviderMisses.length - 12} more)` : ""}. Likely dataset or CRM/config, not one model.`,
    );
  }

  const fnByCategory = new Map<string, number>();
  for (const f of failures) {
    if (f.score !== HANDOVER_SCORE_NAMES.trigger) continue;
    const cr = failByCaseProvider(results).get(`${f.caseId}\0${f.provider}`);
    if (!cr || cr.case.expect.handover !== "must_fire") continue;
    fnByCategory.set(f.category, (fnByCategory.get(f.category) ?? 0) + 1);
  }
  const fnClusters = [...fnByCategory.entries()].sort((a, b) => b[1] - a[1]);
  if (fnClusters.length > 0) {
    const top = fnClusters
      .slice(0, 4)
      .map(([cat, n]) => `${cat} (${n})`)
      .join(", ");
    lines.push(`False-negative clusters by category: ${top}.`);
  }

  const fpCount = failures.filter(
    (f) =>
      f.score === HANDOVER_SCORE_NAMES.trigger &&
      results.find((r) => r.case.id === f.caseId && r.turn.provider === f.provider)?.case.expect
        .handover === "must_not_fire",
  ).length;
  if (fpCount > 0) {
    lines.push(`${fpCount} handover false positive(s) on must_not_fire cases (unnecessary handover).`);
  }

  const finalFails = failures.filter((f) => f.score === HANDOVER_SCORE_NAMES.finalMessage);
  if (finalFails.length > 0) {
    const toneHints = finalFails.filter((f) => /tone|forbidden|phrase|mention/i.test(f.reason)).length;
    if (toneHints > 0) {
      lines.push(
        `${toneHints} final-message failure(s) look like tone, forbidden phrase, or missing-mention checks.`,
      );
    } else {
      lines.push(`${finalFails.length} final-message quality failure(s).`);
    }
  }

  const tagFails = failures.filter((f) => f.score === HANDOVER_SCORE_NAMES.crmTag);
  if (tagFails.length > 0) {
    let mismatch = 0;
    for (const f of tagFails) {
      const cr = failByCaseProvider(results).get(`${f.caseId}\0${f.provider}`);
      if (cr && crmTagMismatch(cr)) mismatch += 1;
    }
    if (mismatch > 0) {
      lines.push(
        `${mismatch} CRM tag failure(s): tool reported tagAdded but HighLevel crmAfter does not include the configured tag.`,
      );
    } else {
      lines.push(`${tagFails.length} CRM tag assertion failure(s).`);
    }
  }

  const reasonFails = failures.filter((f) => f.score === HANDOVER_SCORE_NAMES.reason).length;
  if (reasonFails > 0) {
    lines.push(`${reasonFails} handover reason mismatch(es) between tool and DB.`);
  }

  const muteFails = failures.filter((f) => f.score === HANDOVER_SCORE_NAMES.botStop).length;
  if (muteFails > 0) {
    lines.push(`${muteFails} follow-up mute probe failure(s) (bot replied when it should stay silent).`);
  }

  return lines;
}