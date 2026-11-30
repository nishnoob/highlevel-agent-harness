import { z } from "zod";

import { searchKnowledgeBase } from "@/lib/kb/search";
import { registerTool } from "@/lib/skills/tool-registry";
import type { ToolDefinition } from "@/lib/skills/types";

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