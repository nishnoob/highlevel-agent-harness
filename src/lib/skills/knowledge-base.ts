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
  description:
    "Selective RAG over Open Road Dealership Markdown docs for policies, vehicles, showroom information, and support.",
  tools: ["search_knowledge_base"],
  settingsSchema: knowledgeBaseSettingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  instructions: () =>
    [
      "## Knowledge base (RAG)",
      "Call search_knowledge_base when the customer asks for dealership facts: warranty, financing policy, test drives, vehicle specs listed in the KB, showroom hours, documentation, or support process.",
      "Do not call it for greetings, thanks, chit-chat, appointment booking, contact field updates, or human handover.",
      "Answer only using information from the returned chunks. If status is no_relevant_results, say you do not have that detail and offer to have the team follow up—do not guess.",
      "A vehicle documented in the KB does not confirm it is available for purchase today—direct availability questions to the sales team.",
      "Never invent sunroof or feature details, accident history, EMI amounts, discounts, refund approvals, loan guarantees, or exact showroom address unless the chunks state them clearly.",
    ].join("\n"),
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