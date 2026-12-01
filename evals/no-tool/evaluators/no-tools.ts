import type { CapturedTurn, ScoreResult } from "../../core/types";
import type { NoToolCase } from "../dataset/schema";
import { NO_TOOL_SCORE_NAMES, type NoToolEvaluator } from "../types";

export const noToolsEvaluator: NoToolEvaluator = {
  id: "no-tools",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    const called = t.toolCalls.map((x) => x.toolName);
    const pass = c.expect.noTools && called.length === 0;
    const results: ScoreResult[] = [
      {
        name: NO_TOOL_SCORE_NAMES.noTools,
        value: pass ? 1 : 0,
        pass,
        reason: pass
          ? "agent made no tool calls"
          : `expected zero tools but called: ${called.join(", ") || "(unknown)"}`,
        details: { toolsCalled: called },
      },
    ];

    const delta = t.vectorStore.indexScanDelta;
    const fired: string[] = [];
    if (t.retrieval.invoked) fired.push("retrieval.invoked=true");
    if (t.vectorStore.toolCallObserved) fired.push("search_knowledge_base in message parts");
    if (delta !== null && delta !== 0) fired.push(`kb index idx_scan delta=${delta}`);
    const clean = fired.length === 0;
    results.push({
      name: NO_TOOL_SCORE_NAMES.vectorStoreClean,
      value: clean ? 1 : 0,
      pass: clean,
      reason: clean
        ? "vector store untouched"
        : `vector store activity on a no-tool case: ${fired.join("; ")}`,
      details: {
        invoked: t.retrieval.invoked,
        toolCallObserved: t.vectorStore.toolCallObserved,
        indexScanDelta: delta,
        signals: fired,
      },
    });

    return results;
  },
};