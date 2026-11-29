import { streamText, type ModelMessage } from "ai";

import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { classifyLlmError, createMissingApiKeyError, type ClassifiedAgentError } from "@/lib/llm/errors";
import { isOpenRouterConfigured, resolveLanguageModel } from "@/lib/llm/registry";

export type StreamTurnResult =
  | {
      ok: true;
      text: string;
      durationMs: number;
    }
  | {
      ok: false;
      error: ClassifiedAgentError;
      partialText: string;
      durationMs: number;
    };

export async function streamAgentTurn(params: {
  config: AgentHarnessConfig;
  messages: ModelMessage[];
  abortSignal?: AbortSignal;
  timeoutMs?: number;
  onStart?: () => void;
  onDelta?: (delta: string) => void;
}): Promise<StreamTurnResult> {
  const { config, messages, abortSignal, timeoutMs = 45_000, onStart, onDelta } = params;
  const startedAt = Date.now();

  if (!isOpenRouterConfigured()) {
    return {
      ok: false,
      error: createMissingApiKeyError(),
      partialText: "",
      durationMs: Date.now() - startedAt,
    };
  }

  const timeoutController = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    timeoutController.abort(new DOMException("LLM generation timed out", "TimeoutError"));
  }, timeoutMs);

  const combinedSignal = abortSignal
    ? AbortSignal.any([timeoutController.signal, abortSignal])
    : timeoutController.signal;

  let fullText = "";

  try {
    onStart?.();

    const result = streamText({
      model: resolveLanguageModel(config.model),
      instructions: config.systemPrompt,
      messages,
      temperature: config.temperature,
      maxOutputTokens: 1024,
      maxRetries: 1,
      abortSignal: combinedSignal,
    });

    for await (const part of result.stream) {
      if (part.type === "text-delta") {
        if (part.text.length > 0) {
          fullText += part.text;
          onDelta?.(part.text);
        }
      } else if (part.type === "error") {
        const classified = classifyLlmError(part.error, {
          provider: config.provider,
          model: config.model,
          timedOut,
          callerAborted: Boolean(abortSignal?.aborted && !timedOut),
        });
        return {
          ok: false,
          error: classified,
          partialText: fullText,
          durationMs: Date.now() - startedAt,
        };
      } else if (part.type === "abort") {
        const classified = classifyLlmError(new DOMException("Aborted", timedOut ? "TimeoutError" : "AbortError"), {
          provider: config.provider,
          model: config.model,
          timedOut,
          callerAborted: Boolean(abortSignal?.aborted && !timedOut),
        });
        return {
          ok: false,
          error: classified,
          partialText: fullText,
          durationMs: Date.now() - startedAt,
        };
      }
    }

    if (fullText.trim().length === 0) {
      return {
        ok: false,
        error: {
          code: "empty_response",
          userMessage: `OpenRouter (${config.model}) finished without generating any reply text.`,
          isRetryable: true,
          rawMessage: "Model stream completed with empty text output",
        },
        partialText: "",
        durationMs: Date.now() - startedAt,
      };
    }

    return {
      ok: true,
      text: fullText,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const classified = classifyLlmError(err, {
      provider: config.provider,
      model: config.model,
      timedOut,
      callerAborted: Boolean(abortSignal?.aborted && !timedOut),
    });
    return {
      ok: false,
      error: classified,
      partialText: fullText,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}