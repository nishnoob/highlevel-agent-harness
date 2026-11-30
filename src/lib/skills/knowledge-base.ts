import { z } from "zod";

import { DEFAULT_RAG_THRESHOLD, DEFAULT_RAG_TOP_K } from "@/lib/kb/constants";
import { registerSkill } from "@/lib/skills/registry";
import type { SkillDefinition } from "@/lib/skills/types";

export const knowledgeBaseSettingsSchema = z.object({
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

const defaultSettings = knowledgeBaseSettingsSchema.parse({});

const def: SkillDefinition = {
  id: "knowledge_base",
  name: "Knowledge base",
  settingsSchema: knowledgeBaseSettingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  buildToolContext: (_toolName, settings) => {
    const parsed = knowledgeBaseSettingsSchema.parse(settings);
    return {
      topK: parsed.topK,
      ragThreshold: parsed.ragThreshold,
    };
  },
};

export function registerKnowledgeBaseSkill(): void {
  registerSkill(def);
}