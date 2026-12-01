import type { ScoreResult } from "../../core/types";
import type { HandoverCase } from "../dataset/schema";
import type { HandoverEvaluator, HandoverEvaluatorContext, HandoverTurn } from "../types";
import { botStopEvaluator } from "./bot-stop";
import { crmEvaluator } from "./crm";
import { finalMessageEvaluator } from "./final-message";
import { localStateEvaluator } from "./local-state";
import { reasonEvaluator } from "./reason";
import { summaryEvaluator } from "./summary";
import { terminalityEvaluator } from "./terminality";
import { triggerEvaluator } from "./trigger";

export const EVALUATORS: HandoverEvaluator[] = [
  triggerEvaluator,
  terminalityEvaluator,
  reasonEvaluator,
  summaryEvaluator,
  crmEvaluator,
  localStateEvaluator,
  finalMessageEvaluator,
  botStopEvaluator,
];

export const EVALUATOR_VERSION = "handover-1";

export async function evaluateCase(
  c: HandoverCase,
  t: HandoverTurn,
  ctx: HandoverEvaluatorContext,
): Promise<ScoreResult[]> {
  const all: ScoreResult[] = [];
  for (const evaluator of EVALUATORS) {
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