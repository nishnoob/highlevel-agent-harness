import { isStepCount, streamText, type ModelMessage, type ToolSet } from "ai";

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

type StreamAgentTurnParams = {
  config: AgentHarnessConfig;
  messages: ModelMessage[];
  abortSignal?: AbortSignal;
  timeoutMs?: number;
  onStart?: () => void;
  onDelta?: (delta: string) => void;
  tools?: ToolSet;
  activeTools?: string[];
  toolsContext?: Record<string, unknown>;
  instructionsSuffix?: string;
  prepareStep?: Parameters<typeof streamText>[0]["prepareStep"];
};

export async function streamAgentTurn(params: StreamAgentTurnParams): Promise<StreamTurnResult> {
  const {
    config,
    messages,
    abortSignal,
    timeoutMs = 45_000,
    onStart,
    onDelta,
    tools,
    activeTools,
    toolsContext,
    instructionsSuffix,
    prepareStep,
  } = params;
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

  let streamTextForCustomer = "";
  let currentStepText = "";
  let finalStepText = "";
  let steps = 0;

  const hasTools = Boolean(tools && Object.keys(tools).length > 0);
  const instructions = instructionsSuffix
    ? `${config.systemPrompt}\n\n${instructionsSuffix}`
    : config.systemPrompt;

  try {
    onStart?.();

    const baseStreamParams = {
      model: resolveLanguageModel(config.model),
      instructions,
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
    };

    const result = hasTools
      ? streamText({
          ...baseStreamParams,
          tools: tools as ToolSet,
          activeTools,
          toolsContext: (toolsContext ?? {}) as never,
          ...(prepareStep ? { prepareStep } : {}),
        })
      : streamText(baseStreamParams);

    for await (const part of result.stream) {
      if (part.type === "text-delta") {
        if (part.text.length > 0) {
          streamTextForCustomer += part.text;
          currentStepText += part.text;
          onDelta?.(part.text);
        }
      } else if (part.type === "finish-step") {
        steps += 1;
        finalStepText = currentStepText;
        currentStepText = "";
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
          partialText: streamTextForCustomer,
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
          partialText: streamTextForCustomer,
          durationMs: Date.now() - startedAt,
          usage,
          steps,
        };
      }
    }

    if (currentStepText.length > 0) {
      finalStepText = currentStepText;
    }

    const usage = normalizeUsage(await result.usage);
    const stepCount = steps > 0 ? steps : 1;
    const replyText = finalStepText;

    if (replyText.trim().length === 0) {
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

    const responseMessages = hasTools ? await result.responseMessages : undefined;

    return {
      ok: true,
      text: replyText,
      durationMs: Date.now() - startedAt,
      usage,
      steps: stepCount,
      ...(responseMessages && responseMessages.length > 0 ? { responseMessages } : {}),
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
      partialText: streamTextForCustomer,
      durationMs: Date.now() - startedAt,
      usage: null,
      steps,
    };
  } finally {
    clearTimeout(timer);
  }
}

export type { ClassifiedAgentError };