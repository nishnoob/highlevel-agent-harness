import type { ScoreResult } from "../../core/types";
import type { BookingCase } from "../dataset/schema";
import type { BookingEvaluator, BookingEvaluatorContext, BookingTurn } from "../types";
import { groundingEvaluator } from "./grounding";
import { invariantsEvaluator } from "./invariants";
import { judgeEvaluator } from "./judge";
import { outcomeEvaluator } from "./outcome";
import { toolBehaviorEvaluator } from "./tool-behavior";

export const EVALUATORS: BookingEvaluator[] = [
  outcomeEvaluator,
  toolBehaviorEvaluator,
  groundingEvaluator,
  invariantsEvaluator,
  judgeEvaluator,
];

export const EVALUATOR_VERSION = "booking-1";

export async function evaluateCase(
  c: BookingCase,
  t: BookingTurn,
  ctx: BookingEvaluatorContext,
): Promise<ScoreResult[]> {
  if (t.infraError) {
    return [];
  }

  const deterministic = EVALUATORS.filter((e) => e.id !== "judge");
  const all: ScoreResult[] = [];

  for (const evaluator of deterministic) {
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

  try {
    all.push(...(await judgeEvaluator.evaluate(c, t, ctx)));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    all.push({
      name: `evaluator.error.${judgeEvaluator.id}`,
      value: 0,
      pass: false,
      reason: `evaluator ${judgeEvaluator.id} threw: ${message}`,
      details: { evaluator: judgeEvaluator.id, version: judgeEvaluator.version },
    });
  }

  return all;
}