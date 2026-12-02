import { z } from "zod";

import { isValidModelForProvider, LLM_PROVIDER_IDS } from "@/lib/llm/catalog";

/** OpenRouter gateway reasoning.effort values (per-model lists may be a subset). */
export const REASONING_EFFORT_VALUES = [
  "max",
  "xhigh",
  "high",
  "medium",
  "low",
  "minimal",
  "none",
] as const;

export type ReasoningEffort = (typeof REASONING_EFFORT_VALUES)[number];

export const agentConfigSchema = z
  .object({
    provider: z.enum(LLM_PROVIDER_IDS),
    model: z.string().trim().min(1, "Select a model").max(120),
    systemPrompt: z
      .string()
      .trim()
      .min(1, "System prompt cannot be empty")
      .max(8000, "System prompt must be at most 8,000 characters"),
    temperature: z
      .number({ message: "Enter a number between 0 and 2" })
      .min(0, "Temperature must be at least 0")
      .max(2, "Temperature must be at most 2"),
    reasoningEffort: z.enum(REASONING_EFFORT_VALUES),
  })
  .refine((values) => isValidModelForProvider(values.provider, values.model), {
    path: ["model"],
    message: "Selected model does not belong to the active provider",
  });

export type AgentHarnessConfig = z.infer<typeof agentConfigSchema>;
