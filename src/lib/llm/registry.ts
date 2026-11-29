import { createOpenRouter } from "@openrouter/ai-sdk-provider";

import type { LLMProvider } from "@/lib/llm/provider";
import { streamAgentTurn } from "@/lib/llm/runner";
import type { LLMProviderId } from "@/lib/llm/catalog";

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
  compatibility: "strict",
});

export function pickInitialProvider(): LLMProviderId {
  return "openai";
}

export function isOpenRouterConfigured(): boolean {
  const val = process.env.OPENROUTER_API_KEY;
  return typeof val === "string" && val.trim().length > 0;
}

export function resolveLanguageModel(modelSlug: string) {
  return openrouter.chat(modelSlug);
}

export const openRouterLlmProvider: LLMProvider = {
  streamTurn: streamAgentTurn,
};