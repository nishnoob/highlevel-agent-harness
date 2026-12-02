import { eq } from "drizzle-orm";

import { REASONING_EFFORT_VALUES, type AgentHarnessConfig, type ReasoningEffort } from "@/lib/agent/config-schemas";
import { getDb } from "@/lib/db/client";
import { agentConfig } from "@/lib/db/schema";
import type { LLMProviderId } from "@/lib/llm/catalog";

export type StoredAgentConfig = AgentHarnessConfig & {
  updatedAt: string;
};

type ConfigRow = {
  provider: string;
  model: string;
  systemPrompt: string;
  temperature: number;
  reasoningEffort: string;
  updatedAt: Date;
};

function rowToConfig(row: ConfigRow): StoredAgentConfig {
  return {
    provider: row.provider as LLMProviderId,
    model: row.model,
    systemPrompt: row.systemPrompt,
    temperature: row.temperature,
    reasoningEffort: (REASONING_EFFORT_VALUES as readonly string[]).includes(row.reasoningEffort)
      ? (row.reasoningEffort as ReasoningEffort)
      : "none",
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function readAgentConfig(): Promise<StoredAgentConfig | null> {
  const [row] = await getDb()
    .select({
      provider: agentConfig.provider,
      model: agentConfig.model,
      systemPrompt: agentConfig.systemPrompt,
      temperature: agentConfig.temperature,
      reasoningEffort: agentConfig.reasoningEffort,
      updatedAt: agentConfig.updatedAt,
    })
    .from(agentConfig)
    .where(eq(agentConfig.id, 1))
    .limit(1);
  return row ? rowToConfig(row) : null;
}

export async function upsertAgentConfig(config: AgentHarnessConfig): Promise<StoredAgentConfig> {
  const [row] = await getDb()
    .insert(agentConfig)
    .values({
      id: 1,
      provider: config.provider,
      model: config.model,
      systemPrompt: config.systemPrompt,
      temperature: config.temperature,
      reasoningEffort: config.reasoningEffort,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: agentConfig.id,
      set: {
        provider: config.provider,
        model: config.model,
        systemPrompt: config.systemPrompt,
        temperature: config.temperature,
        reasoningEffort: config.reasoningEffort,
        updatedAt: new Date(),
      },
    })
    .returning({
      provider: agentConfig.provider,
      model: agentConfig.model,
      systemPrompt: agentConfig.systemPrompt,
      temperature: agentConfig.temperature,
      reasoningEffort: agentConfig.reasoningEffort,
      updatedAt: agentConfig.updatedAt,
    });
  return rowToConfig(row!);
}
