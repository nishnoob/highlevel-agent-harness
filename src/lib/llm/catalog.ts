export const LLM_PROVIDER_IDS = ["openai", "anthropic", "google"] as const;

export type LLMProviderId = (typeof LLM_PROVIDER_IDS)[number];

export const OPENROUTER_ENV_KEY = "OPENROUTER_API_KEY";

type ProviderModelOption = {
  id: string;
  label: string;
  description: string;
};

export type ProviderCatalogEntry = {
  id: LLMProviderId;
  label: string;
  defaultModel: string;
  models: ProviderModelOption[];
};

export const PROVIDER_CATALOG: Record<LLMProviderId, ProviderCatalogEntry> = {
  openai: {
    id: "openai",
    label: "OpenAI",
    defaultModel: "openai/gpt-4.1-mini",
    models: [
      { id: "openai/gpt-4.1-mini", label: "GPT-4.1 Mini", description: "Lightweight, reliable chat model" },
      { id: "openai/gpt-4.1", label: "GPT-4.1", description: "Standard flagship non-reasoning model" },
      { id: "openai/gpt-4o-mini", label: "GPT-4o Mini", description: "Cost-effective everyday chat model" },
      { id: "openai/gpt-4o", label: "GPT-4o", description: "High-capability multimodal chat model" },
    ],
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    defaultModel: "anthropic/claude-sonnet-4.5",
    models: [
      { id: "anthropic/claude-sonnet-4.5", label: "Claude Sonnet 4.5", description: "Balanced intelligence and speed" },
      { id: "anthropic/claude-haiku-4.5", label: "Claude Haiku 4.5", description: "Fastest responses for live chat" },
      { id: "anthropic/claude-3.7-sonnet", label: "Claude 3.7 Sonnet", description: "Strong reasoning with extended context" },
    ],
  },
  google: {
    id: "google",
    label: "Google Gemini",
    defaultModel: "google/gemini-2.5-flash",
    models: [
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash", description: "Low-latency streaming for live chat" },
      { id: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro", description: "Stronger reasoning and long context" },
      { id: "google/gemini-2.0-flash-001", label: "Gemini 2.0 Flash", description: "Stable fast Gemini 2.0 variant" },
    ],
  },
};

export const DEFAULT_SYSTEM_PROMPT = `You are the live chat assistant for Open Road Car Rentals, a friendly fictional car rental business.

Persona and tone:
- Warm, professional, and concise. One clarifying question at a time when details are missing.

You help with:
- Vehicle classes and daily rates, insurance and damage waivers, driver requirements, deposits and payment, fuel and mileage, pickup and drop-off locations and hours, booking changes and cancellation policy, and general rental FAQs.
- Collecting name, email, phone, rental budget, and preferred pickup time when the customer is ready to book.
- Use the search_knowledge_base tool when you need authoritative policy or rate details (when available).

Out of scope:
- Flights, hotels unrelated to rental, used car sales, or anything outside car rental. Politely decline and offer to help with a rental instead.

Do not make up specific dollar amounts or legal terms if you are unsure; say you will confirm or ask a follow-up.`;

export function isValidModelForProvider(provider: LLMProviderId, model: string): boolean {
  return PROVIDER_CATALOG[provider].models.some((m) => m.id === model);
}