import { isStepCount, streamText, type ModelMessage } from "ai";

import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { classifyLlmError, createMissingApiKeyError, type ClassifiedAgentError } from "@/lib/llm/errors";
import type { LlmTurnResult } from "@/lib/llm/provider";
import { isOpenRouterConfigured, resolveLanguageModel } from "@/lib/llm/registry";
import type { NormalizedTokenUsage } from "@/lib/memory/types";

export const MAX_OUTPUT_TOKENS = 1024;
export const MAX_TOOL_STEPS = 5;

function normalizeUsage(usage: {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
} | undefined): NormalizedTokenUsage | null {
  if (!usage) return null;
  const inputTokens = usage.inputTokens ?? 0;
  const outputTokens = usage.outputTokens ?? 0;
  const totalTokens = usage.totalTokens ?? inputTokens + outputTokens;
  if (inputTokens === 0 && outputTokens === 0 && totalTokens === 0) return null;
  return { inputTokens, outputTokens, totalTokens };
}

export type StreamTurnResult = LlmTurnResult;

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
      usage: null,
      steps: 0,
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
  let steps = 0;

  try {
    onStart?.();

    const result = streamText({
      model: resolveLanguageModel(config.model),
      instructions: config.systemPrompt,
      messages,
      temperature: config.temperature,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries: 1,
      abortSignal: combinedSignal,
      stopWhen: isStepCount(MAX_TOOL_STEPS),
      runtimeContext: {
        provider: config.provider,
        model: config.model,
      },
      telemetry: {
        isEnabled: true,
        functionId: "llm.generate",
        recordInputs: true,
        recordOutputs: true,
        includeRuntimeContext: {
          provider: true,
          model: true,
        },
      },
    });

    for await (const part of result.stream) {
      if (part.type === "text-delta") {
        if (part.text.length > 0) {
          fullText += part.text;
          onDelta?.(part.text);
        }
      } else if (part.type === "finish-step") {
        steps += 1;
      } else if (part.type === "error") {
        const classified = classifyLlmError(part.error, {
          provider: config.provider,
          model: config.model,
          timedOut,
          callerAborted: Boolean(abortSignal?.aborted && !timedOut),
        });
        const usage = normalizeUsage(await result.usage);
        return {
          ok: false,
          error: classified,
          partialText: fullText,
          durationMs: Date.now() - startedAt,
          usage,
          steps,
        };
      } else if (part.type === "abort") {
        const classified = classifyLlmError(new DOMException("Aborted", timedOut ? "TimeoutError" : "AbortError"), {
          provider: config.provider,
          model: config.model,
          timedOut,
          callerAborted: Boolean(abortSignal?.aborted && !timedOut),
        });
        const usage = normalizeUsage(await result.usage);
        return {
          ok: false,
          error: classified,
          partialText: fullText,
          durationMs: Date.now() - startedAt,
          usage,
          steps,
        };
      }
    }

    const usage = normalizeUsage(await result.usage);
    const stepCount = steps > 0 ? steps : 1;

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
        usage,
        steps: stepCount,
      };
    }

    return {
      ok: true,
      text: fullText,
      durationMs: Date.now() - startedAt,
      usage,
      steps: stepCount,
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
      usage: null,
      steps,
    };
  } finally {
    clearTimeout(timer);
  }
}

export type { ClassifiedAgentError };