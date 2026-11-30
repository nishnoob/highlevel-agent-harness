import type { ModelMessage } from "ai";

import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import type { ClassifiedAgentError } from "@/lib/llm/errors";
import type { NormalizedTokenUsage } from "@/lib/memory/types";

export type LlmTurnResult =
  | {
      ok: true;
      text: string;
      durationMs: number;
      usage: NormalizedTokenUsage | null;
      steps: number;
      stepMs?: number[];
      responseMessages?: ModelMessage[];
    }
  | {
      ok: false;
      error: ClassifiedAgentError;
      partialText: string;
      durationMs: number;
      usage: NormalizedTokenUsage | null;
      steps: number;
      stepMs?: number[];
    };

export type LLMProvider = {
  streamTurn(params: {
    config: AgentHarnessConfig;
    messages: ModelMessage[];
    abortSignal?: AbortSignal;
    timeoutMs?: number;
  }): Promise<LlmTurnResult>;
};