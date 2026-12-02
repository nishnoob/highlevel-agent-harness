import { agentConfigSchema, type AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { readAgentConfig, upsertAgentConfig } from "@/lib/db/config";
import type { LLMProviderId } from "@/lib/llm/catalog";

export type ConfigOverride = {
  provider: LLMProviderId;
  model: string;
  temperature: number;
};

/** The stored system prompt (unchanged by any override). The reporter hashes this. */
export let storedSystemPrompt: string | null = null;

let originalToRestore: AgentHarnessConfig | null = null;
let handlersInstalled = false;

async function restoreOriginal(): Promise<void> {
  const original = originalToRestore;
  originalToRestore = null;
  if (original) await upsertAgentConfig(original);
}

function installSignalHandlers(): void {
  if (handlersInstalled) return;
  handlersInstalled = true;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      console.error(`\n[eval] ${signal}: restoring original agent config...`);
      restoreOriginal()
        .catch((err) => console.error("[eval] FAILED to restore agent config:", err))
        .finally(() => process.exit(signal === "SIGINT" ? 130 : 143));
    });
  }
}

/**
 * Runs `fn` with the stored agent config switched to `override` (system prompt kept), always restoring the
 * original afterwards, including on SIGINT/SIGTERM. The running server reads config per webhook (`getAgentConfig`),
 * so the switch applies to the next turn.
 */
export async function withAgentConfig<T>(override: ConfigOverride, fn: () => Promise<T>): Promise<T> {
  const stored = await readAgentConfig();
  if (!stored) throw new Error("Agent configuration is not set. Save configuration from Model & Prompt first.");

  const original: AgentHarnessConfig = {
    provider: stored.provider,
    model: stored.model,
    systemPrompt: stored.systemPrompt,
    temperature: stored.temperature,
    reasoningEffort: stored.reasoningEffort,
  };
  storedSystemPrompt = original.systemPrompt;

  const next = agentConfigSchema.safeParse({ ...original, ...override });
  if (!next.success) {
    throw new Error(
      `invalid agent config override ${override.provider}/${override.model}: ${next.error.issues.map((i) => i.message).join("; ")}`,
    );
  }

  // Keep the very first original if a previous withAgentConfig is still unwinding.
  originalToRestore ??= original;
  installSignalHandlers();
  await upsertAgentConfig(next.data);
  try {
    return await fn();
  } finally {
    await restoreOriginal();
  }
}

/** Reads the stored system prompt without switching anything (reporter use). */
export async function readStoredSystemPrompt(): Promise<string | null> {
  const stored = await readAgentConfig();
  storedSystemPrompt = stored?.systemPrompt ?? storedSystemPrompt;
  return stored?.systemPrompt ?? null;
}
