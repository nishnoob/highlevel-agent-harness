import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { DEFAULT_SYSTEM_PROMPT, PROVIDER_CATALOG } from "@/lib/llm/catalog";
import { pickInitialProvider } from "@/lib/llm/registry";

type StoredAgentConfig = AgentHarnessConfig & {
  updatedAt: string;
};

const g = globalThis as unknown as { __agentHarnessConfig?: StoredAgentConfig };

function buildInitialConfig(): StoredAgentConfig {
  const provider = pickInitialProvider();
  return {
    provider,
    model: PROVIDER_CATALOG[provider].defaultModel,
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    temperature: 0.4,
    updatedAt: new Date().toISOString(),
  };
}

export function getAgentConfig(): StoredAgentConfig {
  if (!g.__agentHarnessConfig) {
    g.__agentHarnessConfig = buildInitialConfig();
  }
  return g.__agentHarnessConfig;
}

export function setAgentConfig(next: AgentHarnessConfig): StoredAgentConfig {
  const updated: StoredAgentConfig = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  g.__agentHarnessConfig = updated;
  return updated;
}
