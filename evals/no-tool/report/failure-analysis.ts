import type { NoToolCaseResult } from "../types";
import type { NoToolFailure } from "./types";

export function buildFailures(results: NoToolCaseResult[]): NoToolFailure[] {
  const failures: NoToolFailure[] = [];
  for (const cr of results) {
    if (cr.turn.infraError) continue;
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
  return failures.sort(
    (a, b) =>
      a.provider.localeCompare(b.provider) ||
      a.category.localeCompare(b.category) ||
      a.caseId.localeCompare(b.caseId),
  );
}