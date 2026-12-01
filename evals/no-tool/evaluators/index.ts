import type { CapturedTurn, ScoreResult } from "../../core/types";
import type { NoToolCase } from "../dataset/schema";
import type { NoToolEvaluatorContext } from "../types";
import { NO_TOOL_EVALUATORS, type NoToolEvaluator } from "./registry";

export { NO_TOOL_EVALUATORS, EVALUATOR_VERSION } from "./registry";

export async function evaluateCase(
  c: NoToolCase,
  t: CapturedTurn,
  ctx: NoToolEvaluatorContext,
): Promise<ScoreResult[]> {
  const all: ScoreResult[] = [];
  for (const evaluator of NO_TOOL_EVALUATORS) {
    try {
      all.push(...(await evaluator.evaluate(c, t, ctx)));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      all.push({
        name: `evaluator.error.${evaluator.id}`,
        value: 0,
        pass: false,
        reason: `evaluator ${evaluator.id} threw: ${message}`,
        details: {
          evaluator: evaluator.id,
          version: evaluator.version,
          stack: err instanceof Error ? err.stack : undefined,
        },
      });
    }
  }
  return all;
}

export type { NoToolEvaluator };