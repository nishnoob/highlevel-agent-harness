import { LLM_PROVIDER_IDS, PROVIDER_CATALOG, type LLMProviderId } from "@/lib/llm/catalog";

export type ProviderModelReasoningMeta = {
  supportedEfforts: string[] | null;
  mandatory?: boolean;
  defaultEffort?: string;
};

export type ProviderModelOption = {
  id: string;
  label: string;
  reasoning?: ProviderModelReasoningMeta | null;
};

export type ProviderModelOptions = Record<LLMProviderId, ProviderModelOption[]>;

type OpenRouterModelReasoning = {
  supported_efforts?: string[] | null;
  mandatory?: boolean;
  default_effort?: string;
  default_enabled?: boolean;
};

type OpenRouterModel = {
  id: string;
  name?: string;
  created?: number;
  architecture?: { output_modalities?: string[] };
  supported_parameters?: string[];
  reasoning?: OpenRouterModelReasoning | null;
};

function mapModelReasoning(model: OpenRouterModel): ProviderModelReasoningMeta | undefined {
  const reasoning = model.reasoning;
  if (reasoning == null || typeof reasoning !== "object") return undefined;
  return {
    supportedEfforts: reasoning.supported_efforts ?? null,
    mandatory: reasoning.mandatory,
    defaultEffort: reasoning.default_effort,
  };
}

const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";

/** Keeps text chat models that support tool calls, which the harness requires. */
function isUsableChatModel(provider: LLMProviderId, model: OpenRouterModel): boolean {
  if (!model.id.startsWith(PROVIDER_CATALOG[provider].slugPrefix)) return false;
  // Skip batch, free, and alias variants (":batch", ":free", "~google/...").
  if (model.id.includes(":") || model.id.startsWith("~")) return false;
  const outputs = model.architecture?.output_modalities ?? [];
  if (!outputs.includes("text") || outputs.some((m) => m !== "text")) return false;
  if (!model.supported_parameters?.includes("tools")) return false;
  if (provider === "google" && !model.id.includes("gemini")) return false;
  return true;
}

/** Fetches OpenRouter's public model catalog and groups usable chat models by provider family. */
export async function listProviderModels(): Promise<ProviderModelOptions> {
  const res = await fetch(OPENROUTER_MODELS_URL, { next: { revalidate: 3600 } });
  if (!res.ok) {
    throw new Error(`OpenRouter model list returned HTTP ${res.status}`);
  }
  const body = (await res.json()) as { data?: OpenRouterModel[] };
  const models = body.data ?? [];

  const grouped = {} as ProviderModelOptions;
  for (const provider of LLM_PROVIDER_IDS) {
    grouped[provider] = models
      .filter((model) => isUsableChatModel(provider, model))
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
      .map((model) => {
        const reasoning = mapModelReasoning(model);
        return {
          id: model.id,
          // OpenRouter names look like "Google: Gemini 3.6 Flash"; drop the vendor prefix.
          label: model.name?.replace(/^[^:]+:\s*/, "") || model.id,
          ...(reasoning !== undefined ? { reasoning } : {}),
        };
      });
  }
  return grouped;
}
