import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText } from "ai";

import type { JudgeFn } from "../../core/types";

/**
 * One fixed judge for every provider under test, so cross-provider comparisons are not skewed by
 * self-preference. Default is outside the openai/anthropic/google families being evaluated.
 * Override with EVAL_JUDGE_MODEL (any OpenRouter slug).
 */
export const DEFAULT_JUDGE_MODEL = "deepseek/deepseek-v4-flash";

export function resolveJudgeModel(): string {
  return process.env.EVAL_JUDGE_MODEL?.trim() || DEFAULT_JUDGE_MODEL;
}

export function createJudge(model = resolveJudgeModel()): JudgeFn {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is required for the LLM judge (or run with --no-judge)");
  }
  const openrouter = createOpenRouter({ apiKey, compatibility: "strict" });

  return async ({ system, prompt }) => {
    const result = await generateText({
      model: openrouter.chat(model),
      instructions: system,
      prompt,
      temperature: 0,
      // Reasoning models (DeepSeek, Grok) bill thinking tokens against this cap; 2048 ran out and returned empty text.
      maxOutputTokens: 8192,
      maxRetries: 2,
    });
    return { text: result.text };
  };
}
