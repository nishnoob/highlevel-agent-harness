import type { CapturedTurn, Evaluator, EvaluatorContext, ScoreResult } from "../../core/types";
import type { EvalCase } from "../dataset/schema";
import { abstentionEvaluator } from "./abstention";
import { expectedToolEvaluator } from "./expected-tool";
import { groundednessEvaluator } from "./groundedness";
import { rankingEvaluator } from "./ranking";
import { triggerEvaluator } from "./trigger";

export const RETRIEVAL_EVALUATORS: Evaluator[] = [
  triggerEvaluator,
  rankingEvaluator,
  groundednessEvaluator,
  abstentionEvaluator,
  expectedToolEvaluator,
];

/** Suite version + every evaluator's own version; bump an evaluator's `version` when its scoring changes. */
export const EVALUATOR_VERSION = `retrieval-eval@1.0.0+${RETRIEVAL_EVALUATORS.map((e) => `${e.id}@${e.version}`).join("+")}`;

/** Run every evaluator. An evaluator that throws becomes a failing `evaluator.error.<id>` score. */
export async function evaluateCase(c: EvalCase, t: CapturedTurn, ctx: EvaluatorContext): Promise<ScoreResult[]> {
  const all: ScoreResult[] = [];
  for (const evaluator of RETRIEVAL_EVALUATORS) {
    try {
      all.push(...(await evaluator.evaluate(c, t, ctx)));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      all.push({
        name: `evaluator.error.${evaluator.id}`,
        value: 0,
        pass: false,
        reason: `evaluator ${evaluator.id} threw: ${message}`,
        details: { evaluator: evaluator.id, version: evaluator.version, stack: err instanceof Error ? err.stack : undefined },
      });
    }
  }
  return all;
}
