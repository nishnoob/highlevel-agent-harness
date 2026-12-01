export const LLM_PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "deepseek",
  "meta-llama",
  "mistralai",
  "x-ai",
  "qwen",
] as const;

export type LLMProviderId = (typeof LLM_PROVIDER_IDS)[number];

export const OPENROUTER_ENV_KEY = "OPENROUTER_API_KEY";

export type ProviderCatalogEntry = {
  id: LLMProviderId;
  label: string;
  /** OpenRouter slug prefix for this family, e.g. "google/". Model lists are fetched live from OpenRouter. */
  slugPrefix: string;
  defaultModel: string;
};

export const PROVIDER_CATALOG: Record<LLMProviderId, ProviderCatalogEntry> = {
  openai: {
    id: "openai",
    label: "OpenAI",
    slugPrefix: "openai/",
    defaultModel: "openai/gpt-4.1-mini",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    slugPrefix: "anthropic/",
    defaultModel: "anthropic/claude-haiku-4.5",
  },
  google: {
    id: "google",
    label: "Google Gemini",
    slugPrefix: "google/",
    defaultModel: "google/gemini-2.5-flash-lite",
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    slugPrefix: "deepseek/",
    defaultModel: "deepseek/deepseek-v4-flash",
  },
  "meta-llama": {
    id: "meta-llama",
    label: "Meta Llama",
    slugPrefix: "meta-llama/",
    defaultModel: "meta-llama/llama-4-scout",
  },
  mistralai: {
    id: "mistralai",
    label: "Mistral",
    slugPrefix: "mistralai/",
    defaultModel: "mistralai/mistral-small-2603",
  },
  "x-ai": {
    id: "x-ai",
    label: "xAI Grok",
    slugPrefix: "x-ai/",
    defaultModel: "x-ai/grok-4.6",
  },
  qwen: {
    id: "qwen",
    label: "Qwen",
    slugPrefix: "qwen/",
    defaultModel: "qwen/qwen3.8-flash",
  },
};

/** Structural check only. Whether OpenRouter currently serves the slug is decided at request time. */
export function isValidModelForProvider(provider: LLMProviderId, model: string): boolean {
  const { slugPrefix } = PROVIDER_CATALOG[provider];
  return model.startsWith(slugPrefix) && model.length > slugPrefix.length;
}
