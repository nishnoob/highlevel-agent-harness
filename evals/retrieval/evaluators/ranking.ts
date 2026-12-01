import {
  firstRelevantRank,
  precisionAtK,
  rankedDocIds,
  recallAtK,
  reciprocalRank,
} from "../../core/metrics";
import { SCORE_NAMES, type Evaluator, type RetrievalInvocation, type ScoreResult } from "../../core/types";

/**
 * Retrieval quality for "required" cases, doc level (chunks collapsed to ranked doc ids), K = ctx.topK.
 *
 * Which invocation is scored: the LAST one with status "ok" (the agent's final, successful query).
 * DECISION: if retrieval was invoked but no invocation is "ok" (no chunk above threshold, or tool error),
 * the metrics are emitted as 0 with reason "retrieval returned no chunks above threshold". The agent did
 * try, and the retriever returned nothing useful, so this counts as a retrieval miss. If retrieval was
 * never invoked, only the `ranking.e2e.*` variants are emitted (0): that failure belongs to the trigger
 * evaluator and must not pollute the "given retrieval happened" metrics.
 */
export const rankingEvaluator: Evaluator = {
  id: "ranking",
  version: "1.0.0",
  evaluate(c, t, ctx) {
    if (t.infraError) return [];
    if (c.expect.retrieval !== "required") return [];

    const expected = c.expect.relevantDocs.map((d) => d.id);
    const relevant = new Set(expected);
    const k = ctx.topK;
    const results: ScoreResult[] = [];

    const invocations = t.retrieval.invocations;
    const lastOk = [...invocations].reverse().find((i) => i.status === "ok");

    if (!t.retrieval.invoked) {
      const reason = `retrieval was never invoked (expected ${expected.join(", ")}); e2e metrics count as 0`;
      const details = { expectedDocIds: expected, rankedDocIds: [], query: null, k };
      pushMetrics(results, "e2e", { precision: 0, recall: 0, rr: 0 }, reason, details);
      return results;
    }

    let ranked: string[] = [];
    let metrics = { precision: 0, recall: 0, rr: 0 };
    let reason: string;
    let query: string | null = null;

    if (lastOk) {
      query = lastOk.query;
      ranked = rankedDocIds(lastOk.chunks);
      metrics = {
        precision: precisionAtK(ranked, relevant, k),
        recall: recallAtK(ranked, relevant, k),
        rr: reciprocalRank(ranked, relevant),
      };
      reason = describeRanking(expected, lastOk, ranked, relevant);
    } else {
      const lastInv = invocations[invocations.length - 1];
      query = lastInv?.query ?? null;
      const cands = (lastInv?.candidates ?? [])
        .slice(0, 3)
        .map((x) => `${x.docId} (score ${x.score.toFixed(2)})`)
        .join(", ");
      reason =
        `retrieval returned no chunks above threshold (expected ${expected.join(", ")})` +
        (lastInv?.status === "error" ? ` [tool error: ${lastInv.errorMessage ?? "unknown"}]` : "") +
        (cands ? `; best below-threshold candidates: ${cands}` : "");
    }

    const details = {
      query,
      allQueries: invocations.map((i) => i.query),
      rankedDocIds: ranked,
      expectedDocIds: expected,
      k,
      invocationStatus: lastOk ? "ok" : (invocations[invocations.length - 1]?.status ?? null),
    };
    pushMetrics(results, "", metrics, reason, details);
    pushMetrics(results, "e2e", metrics, reason, details);
    return results;
  },
};

function pushMetrics(
  out: ScoreResult[],
  variant: "" | "e2e",
  m: { precision: number; recall: number; rr: number },
  reason: string,
  details: Record<string, unknown>,
) {
  const e2e = variant === "e2e";
  const names = e2e
    ? [SCORE_NAMES.e2ePrecisionAtK, SCORE_NAMES.e2eRecallAtK, SCORE_NAMES.e2eMrr]
    : [SCORE_NAMES.precisionAtK, SCORE_NAMES.recallAtK, SCORE_NAMES.mrr];
  // Only the (non-e2e) MRR carries a verdict: "at least one relevant doc retrieved". Everything else is a
  // continuous metric (pass null) so a case is not failed three times for the same miss.
  out.push({ name: names[0], value: m.precision, pass: null, reason, details });
  out.push({ name: names[1], value: m.recall, pass: null, reason, details });
  out.push({ name: names[2], value: m.rr, pass: e2e ? null : m.rr > 0, reason, details });
}

function describeRanking(
  expected: string[],
  inv: RetrievalInvocation,
  ranked: string[],
  relevant: Set<string>,
): string {
  const bestScore = new Map<string, number>();
  for (const ch of inv.chunks) if (!bestScore.has(ch.docId)) bestScore.set(ch.docId, ch.score);
  const retrieved = ranked.map((id) => `${id} (score ${bestScore.get(id)!.toFixed(2)})`).join(", ") || "nothing";
  const rank = firstRelevantRank(ranked, relevant);
  const missing = expected.filter((id) => !ranked.includes(id));
  const found = expected
    .filter((id) => ranked.includes(id))
    .map((id) => `${id} rank ${ranked.indexOf(id) + 1}`)
    .join(", ");
  const tail = rank === null ? "no expected doc retrieved" : found + (missing.length ? `; missing ${missing.join(", ")}` : "");
  return `expected ${expected.join(", ")}, retrieved ${retrieved}, ${tail}`;
}
