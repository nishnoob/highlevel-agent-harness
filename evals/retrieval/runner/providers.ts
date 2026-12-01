import { isValidModelForProvider, LLM_PROVIDER_IDS, PROVIDER_CATALOG } from "@/lib/llm/catalog";

import type { ProviderId } from "../../core/types";

export type ProviderTarget = { provider: ProviderId; model: string };

export const PROVIDER_TARGETS: ProviderTarget[] = LLM_PROVIDER_IDS.map((provider) => ({
  provider,
  model: PROVIDER_CATALOG[provider].defaultModel,
}));

function isProviderId(value: string): value is ProviderId {
  return (LLM_PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * Parses the `--providers` value: comma-separated `provider` or `provider=model` entries, e.g.
 * `openai,google=google/gemini-2.5-pro`. Undefined/empty means all default targets. Throws a readable error on
 * unknown providers or models that do not belong to the provider.
 */
export function parseProviderTargets(arg: string | undefined): ProviderTarget[] {
  const entries = (arg ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (entries.length === 0) return PROVIDER_TARGETS;

  return entries.map((entry) => {
    const [providerRaw = "", model] = entry.split("=").map((s) => s.trim());
    if (!isProviderId(providerRaw)) {
      throw new Error(`unknown provider "${providerRaw}" (expected one of: ${LLM_PROVIDER_IDS.join(", ")})`);
    }
    const resolved = model || PROVIDER_CATALOG[providerRaw].defaultModel;
    if (!isValidModelForProvider(providerRaw, resolved)) {
      const valid = PROVIDER_CATALOG[providerRaw].models.map((m) => m.id).join(", ");
      throw new Error(`model "${resolved}" does not belong to provider ${providerRaw} (valid: ${valid})`);
    }
    return { provider: providerRaw, model: resolved };
  });
}
