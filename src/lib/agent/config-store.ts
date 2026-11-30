import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { readAgentConfig, upsertAgentConfig, type StoredAgentConfig } from "@/lib/db/config";

export class AgentConfigMissingError extends Error {
  constructor() {
    super("Agent configuration is not set. Save configuration from Model & Prompt.");
    this.name = "AgentConfigMissingError";
  }
}

export async function getAgentConfig(): Promise<StoredAgentConfig> {
  const existing = await readAgentConfig();
  if (!existing) {
    throw new AgentConfigMissingError();
  }
  return existing;
}

export async function setAgentConfig(next: AgentHarnessConfig): Promise<StoredAgentConfig> {
  return upsertAgentConfig(next);
}

export type { StoredAgentConfig };