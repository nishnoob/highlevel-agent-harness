import { z } from "zod";

import { DEFAULT_RAG_THRESHOLD, DEFAULT_RAG_TOP_K } from "@/lib/kb/constants";
import { searchKnowledgeBase } from "@/lib/kb/search";
import { registerTool } from "@/lib/skills/tool-registry";
import type { ToolDefinition, TurnContext } from "@/lib/skills/types";

const knowledgeBaseSettingsSchema = z.object({
  ragThreshold: z
    .number()
    .min(0)
    .max(1)
    .default(DEFAULT_RAG_THRESHOLD)
    .describe("Minimum cosine similarity (0–1). Lower returns more chunks; higher is stricter."),
  topK: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(DEFAULT_RAG_TOP_K)
    .describe("Maximum number of KB chunks to return when the threshold is met."),
});

const knowledgeBaseSettingsDefaults = knowledgeBaseSettingsSchema.parse({}) as Record<string, unknown>;

function buildKnowledgeBaseContext(settings: Record<string, unknown>, _turn: TurnContext): Record<string, unknown> {
  const parsed = knowledgeBaseSettingsSchema.parse({ ...knowledgeBaseSettingsDefaults, ...settings });
  return {
    topK: parsed.topK,
    ragThreshold: parsed.ragThreshold,
  };
}

const inputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2)
    .max(500)
    .describe(
      "Standalone question or topic to look up in the dealership knowledge base (policies, vehicles, showroom, support).",
    ),
});

const contextSchema = z.object({
  topK: z.number().int().min(1).max(10),
  ragThreshold: z.number().min(0).max(1),
});

const def: ToolDefinition = {
  name: "search_knowledge_base",
  description:
    "Search Open Road Dealership knowledge base for policies, vehicle information, business hours, purchasing process, and support topics. " +
    "Use only when you need grounded facts from the KB. Do not use for greetings, thanks, booking, or collecting contact details.",
  inputSchema,
  contextSchema,
  settingsSchema: knowledgeBaseSettingsSchema,
  defaultSettings: knowledgeBaseSettingsDefaults,
  buildContext: buildKnowledgeBaseContext,
  execute: async (input, ctx) => {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      return { status: "error", message: "invalid query" };
    }
    const context = contextSchema.safeParse(ctx.context);
    if (!context.success) {
      return { status: "error", message: "invalid tool context" };
    }

    try {
      return await searchKnowledgeBase({
        query: parsed.data.query,
        topK: context.data.topK,
        ragThreshold: context.data.ragThreshold,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { status: "error", message };
    }
  },
};

export function registerSearchKnowledgeBaseTool(): void {
  registerTool(def);
}