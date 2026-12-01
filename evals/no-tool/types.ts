import type { CapturedTurn, ScoreResult } from "../core/types";
import type { NoToolCase } from "./dataset/schema";

export const NO_TOOL_SCORE_NAMES = {
  noTools: "no_tools.pass",
  vectorStoreClean: "no_tools.vector_store_clean",
  reply: "reply.present",
  forbiddenPhrases: "reply.forbidden_phrases",
} as const;

export type NoToolCaseResult = {
  case: NoToolCase;
  turn: CapturedTurn;
  scores: ScoreResult[];
  passed: boolean;
};

export type NoToolEvaluatorContext = Record<string, never>;

export type NoToolEvaluator = {
  id: string;
  version: string;
  evaluate(c: NoToolCase, t: CapturedTurn, ctx: NoToolEvaluatorContext): Promise<ScoreResult[]> | ScoreResult[];
};