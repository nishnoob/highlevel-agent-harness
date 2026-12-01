/**
 * Pure metric helpers. Everything here is DOCUMENT-level: retrieval returns chunks, several of which
 * may come from the same KB document, so chunks are first collapsed to a ranked list of doc ids.
 */

/** Dedupe chunks by docId, preserving first-seen (= best-ranked) order. */
export function rankedDocIds(chunks: ReadonlyArray<{ docId: string }>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of chunks) {
    if (seen.has(c.docId)) continue;
    seen.add(c.docId);
    out.push(c.docId);
  }
  return out;
}

function hitsInTopK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
  let hits = 0;
  for (const id of ranked.slice(0, Math.max(0, k))) if (relevant.has(id)) hits++;
  return hits;
}

/**
 * Precision@K (doc level).
 *
 * DENOMINATOR DECISION: the number of retrieved docs inside the top K (i.e. min(k, ranked.length)),
 * and 0 when nothing was retrieved. Rationale: the tool returns at most topK *chunks* above a
 * similarity threshold, and after doc-dedup (several chunks of one doc) fewer than K docs can appear.
 * Dividing by a fixed K would punish the retriever for returning a few, all-correct docs, which is
 * exactly what the threshold is designed to do, and would make the metric depend on how the KB is
 * chunked. "Retrieved nothing" is not penalised here (precision 0, nothing to be precise about);
 * that failure mode is captured by recall@K, MRR and the e2e variants.
 * Recall uses the same top-K doc window so the two metrics are always computed on the same list.
 */
export function precisionAtK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
  const denom = Math.min(Math.max(0, k), ranked.length);
  if (denom === 0) return 0;
  return hitsInTopK(ranked, relevant, k) / denom;
}

/** Recall@K (doc level): relevant docs found in the top K / all relevant docs. 0 if none are relevant. */
export function recallAtK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
  if (relevant.size === 0) return 0;
  return hitsInTopK(ranked, relevant, k) / relevant.size;
}

/** 1-based rank of the first relevant doc, or null. */
export function firstRelevantRank(ranked: readonly string[], relevant: ReadonlySet<string>): number | null {
  const i = ranked.findIndex((id) => relevant.has(id));
  return i === -1 ? null : i + 1;
}

/** Reciprocal rank of the first relevant doc (MRR component); 0 when none retrieved. */
export function reciprocalRank(ranked: readonly string[], relevant: ReadonlySet<string>): number {
  const rank = firstRelevantRank(ranked, relevant);
  return rank === null ? 0 : 1 / rank;
}

/** Precision/recall/F1 from confusion counts; 0 (never NaN) on zero denominators. */
export function precisionRecallF1(tp: number, fp: number, fn: number): { precision: number; recall: number; f1: number } {
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { precision, recall, f1 };
}

/** Nearest-rank percentile, p in [0, 100]. Returns 0 for an empty input. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((Math.min(100, Math.max(0, p)) / 100) * sorted.length));
  return sorted[rank - 1];
}

/** Arithmetic mean; 0 for an empty input. */
export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}
