import { createOpenRouter } from "@openrouter/ai-sdk-provider";

import type { LLMProviderId } from "@/lib/llm/catalog";

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
  appName: "HighLevel Convo Agent",
});

export function isOpenRouterConfigured(): boolean {
  const val = process.env.OPENROUTER_API_KEY;
  return typeof val === "string" && val.trim().length > 0;
}

export function pickInitialProvider(): LLMProviderId {
  return "openai";
}

export function resolveLanguageModel(modelSlug: string) {
  return openrouter.chat(modelSlug);
}