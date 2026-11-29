import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { readAgentConfig, upsertAgentConfig, type StoredAgentConfig } from "@/lib/db/config";
import { DEFAULT_SYSTEM_PROMPT, PROVIDER_CATALOG } from "@/lib/llm/catalog";
import { pickInitialProvider } from "@/lib/llm/registry";

function buildDefaultConfig(): AgentHarnessConfig {
  const provider = pickInitialProvider();
  return {
    provider,
    model: PROVIDER_CATALOG[provider].defaultModel,
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    temperature: 0.4,
  };
}

export async function getAgentConfig(): Promise<StoredAgentConfig> {
  const existing = await readAgentConfig();
  if (existing) {
    return existing;
  }
  return upsertAgentConfig(buildDefaultConfig());
}

export async function setAgentConfig(next: AgentHarnessConfig): Promise<StoredAgentConfig> {
  return upsertAgentConfig(next);
}

export type { StoredAgentConfig };