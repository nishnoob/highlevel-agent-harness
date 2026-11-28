import {
  APICallError,
  LoadAPIKeyError,
  NoSuchModelError,
  NoSuchProviderError,
  RetryError,
  StreamProviderError,
} from "ai";

import { OPENROUTER_ENV_KEY, PROVIDER_CATALOG, type LLMProviderId } from "@/lib/llm/catalog";

export type AgentErrorCode =
  | "missing_api_key"
  | "auth_error"
  | "rate_limit"
  | "quota_exceeded"
  | "model_not_found"
  | "provider_error"
  | "empty_response"
  | "timeout"
  | "aborted"
  | "unknown";

export type ClassifiedAgentError = {
  code: AgentErrorCode;
  userMessage: string;
  statusCode?: number;
  isRetryable: boolean;
  rawMessage: string;
};

export function createMissingApiKeyError(): ClassifiedAgentError {
  return {
    code: "missing_api_key",
    userMessage: `OpenRouter API key (${OPENROUTER_ENV_KEY}) is not configured. Add it to .env.local and restart the dev server.`,
    isRetryable: false,
    rawMessage: `Missing environment variable ${OPENROUTER_ENV_KEY}`,
  };
}

export function classifyLlmError(
  rawError: unknown,
  ctx: { provider: LLMProviderId; model: string; timedOut?: boolean; callerAborted?: boolean },
): ClassifiedAgentError {
  const family = PROVIDER_CATALOG[ctx.provider];
  const unwrapped = RetryError.isInstance(rawError) ? rawError.lastError : rawError;
  const rawMessage = unwrapped instanceof Error ? unwrapped.message : String(unwrapped ?? "Unknown LLM error");

  if (ctx.timedOut || (unwrapped instanceof Error && unwrapped.name === "TimeoutError")) {
    return {
      code: "timeout",
      userMessage: `OpenRouter timed out while generating a reply with ${ctx.model}. Please try sending your message again.`,
      isRetryable: true,
      rawMessage,
    };
  }

  if (ctx.callerAborted || (unwrapped instanceof Error && unwrapped.name === "AbortError")) {
    return {
      code: "aborted",
      userMessage: "Generation was superseded by a newer message.",
      isRetryable: false,
      rawMessage,
    };
  }

  if (LoadAPIKeyError.isInstance(unwrapped)) {
    return createMissingApiKeyError();
  }

  if (NoSuchModelError.isInstance(unwrapped) || NoSuchProviderError.isInstance(unwrapped)) {
    return {
      code: "model_not_found",
      userMessage: `Model "${ctx.model}" is not available on OpenRouter for ${family.label}. Choose a valid model in /config.`,
      isRetryable: false,
      rawMessage,
    };
  }

  if (APICallError.isInstance(unwrapped) || StreamProviderError.isInstance(unwrapped)) {
    const statusCode = unwrapped.statusCode;
    const isRetryable = unwrapped.isRetryable ?? false;
    const lower = rawMessage.toLowerCase();

    if (statusCode === 401 || statusCode === 403) {
      return {
        code: "auth_error",
        userMessage: `OpenRouter rejected the API key (HTTP ${statusCode}). Verify ${OPENROUTER_ENV_KEY} in .env.local.`,
        statusCode,
        isRetryable: false,
        rawMessage,
      };
    }

    if (statusCode === 402) {
      return {
        code: "quota_exceeded",
        userMessage:
          "OpenRouter account credits are exhausted (HTTP 402). Add credits at openrouter.ai or pick a cheaper model in /config.",
        statusCode,
        isRetryable: false,
        rawMessage,
      };
    }

    if (statusCode === 404) {
      return {
        code: "model_not_found",
        userMessage: `Model "${ctx.model}" was not found on OpenRouter (HTTP 404). Pick another model in /config.`,
        statusCode,
        isRetryable: false,
        rawMessage,
      };
    }

    if (statusCode === 429) {
      const isQuota =
        lower.includes("insufficient_quota") ||
        lower.includes("quota") ||
        lower.includes("credit balance") ||
        lower.includes("billing") ||
        lower.includes("credits");
      return {
        code: isQuota ? "quota_exceeded" : "rate_limit",
        userMessage: isQuota
          ? "OpenRouter rate or credit limit reached. Check billing at openrouter.ai or wait and try again."
          : "OpenRouter rate limit reached (HTTP 429). Wait a moment and try again.",
        statusCode,
        isRetryable: !isQuota,
        rawMessage,
      };
    }

    return {
      code: "provider_error",
      userMessage: `OpenRouter returned an error${statusCode ? ` (HTTP ${statusCode})` : ""} for ${ctx.model}. Please try again or check /config.`,
      statusCode,
      isRetryable,
      rawMessage,
    };
  }

  return {
    code: "unknown",
    userMessage: `Failed to generate a response via OpenRouter (${ctx.model}). Check server logs or /config.`,
    isRetryable: false,
    rawMessage,
  };
}