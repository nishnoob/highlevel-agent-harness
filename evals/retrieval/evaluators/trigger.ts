import { SCORE_NAMES, type Evaluator, type ScoreResult } from "../../core/types";

/**
 * Did the agent decide to hit the KB when (and only when) it should?
 * Applies to `expect.retrieval` "required" (positive class) and "forbidden" (negative class).
 */
export const triggerEvaluator: Evaluator = {
  id: "trigger",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    const mode = c.expect.retrieval;
    if (mode === "optional") return [];

    const invoked = t.retrieval.invoked;
    const queries = t.retrieval.invocations.map((i) => i.query);
    const results: ScoreResult[] = [];

    let outcome: "TP" | "FP" | "FN" | "TN";
    let reason: string;
    if (mode === "required") {
      outcome = invoked ? "TP" : "FN";
      reason = invoked
        ? `agent called search_knowledge_base as required (query: ${JSON.stringify(queries[0] ?? "")})`
        : "agent did not call search_knowledge_base but KB lookup was required";
    } else {
      outcome = invoked ? "FP" : "TN";
      reason = invoked
        ? `agent called search_knowledge_base (query: ${JSON.stringify(queries[0] ?? "")}) but KB lookup was forbidden for this case (${c.category})`
        : "agent correctly skipped search_knowledge_base";
    }
    const ok = outcome === "TP" || outcome === "TN";
    results.push({
      name: SCORE_NAMES.triggerOutcome,
      value: ok ? 1 : 0,
      pass: ok,
      reason,
      details: { outcome, expectation: mode, invoked, queries },
    });

    if (mode === "forbidden") {
      const delta = t.vectorStore.indexScanDelta;
      const fired: string[] = [];
      if (t.retrieval.invoked) fired.push("retrieval.invoked=true");
      if (t.vectorStore.toolCallObserved) fired.push("search_knowledge_base tool call observed in message parts");
      if (delta !== null && delta !== 0) fired.push(`kb_chunks_embedding_hnsw_idx idx_scan delta=${delta}`);
      const clean = fired.length === 0;
      results.push({
        name: SCORE_NAMES.triggerVectorStoreClean,
        value: clean ? 1 : 0,
        pass: clean,
        reason: clean
          ? `vector store untouched (invoked=false, toolCallObserved=false, indexScanDelta=${delta === null ? "not measured" : delta})`
          : `vector store touched in a forbidden case: ${fired.join("; ")}`,
        details: {
          invoked: t.retrieval.invoked,
          toolCallObserved: t.vectorStore.toolCallObserved,
          indexScanDelta: delta,
          signals: fired,
        },
      });
    }

    return results;
  },
};
