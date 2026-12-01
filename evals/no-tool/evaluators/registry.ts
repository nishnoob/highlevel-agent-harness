import { noToolsEvaluator } from "./no-tools";
import { replyEvaluator } from "./reply";

export const NO_TOOL_EVALUATORS = [noToolsEvaluator, replyEvaluator];

export const EVALUATOR_VERSION = `no-tool-eval@1.0.0+${NO_TOOL_EVALUATORS.map((e) => `${e.id}@${e.version}`).join("+")}`;

export type { NoToolEvaluator } from "../types";