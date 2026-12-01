import type { CapturedTurn } from "../../core/types";
import type { NoToolCase } from "../dataset/schema";
import {
  EVAL_TEMPERATURE,
  PreflightError,
  runPreflight,
  type ProgressEvent,
} from "../../retrieval/runner/execute";
import { withAgentConfig } from "../../retrieval/runner/config-switch";
import type { EvalContext } from "../../retrieval/runner/setup";
import type { ProviderTarget } from "../../retrieval/runner/providers";

import { runNoToolCase } from "./run-case";

export { EVAL_TEMPERATURE, PreflightError, runPreflight };

function progressLine(e: ProgressEvent): string {
  const t = e.turn;
  const ms = t.latency.webhookToSendMs ?? t.latency.turnMs;
  const tools = t.toolCalls.length;
  const label = t.status === "completed" && !t.infraError ? "ok" : `${t.status}${t.infraError ? " (infra)" : ""}`;
  const repeat = e.repeat > 0 ? `#${e.repeat + 1}` : "";
  return `[${e.provider}] ${e.caseId}${repeat} ... ${tools} tool(s) ${label}${ms !== null ? ` ${(ms / 1000).toFixed(1)}s` : ""}  (${e.done}/${e.total})`;
}

export async function executeNoToolRun(input: {
  cases: NoToolCase[];
  providers: ProviderTarget[];
  repeats: number;
  runId: string;
  onProgress?: (event: ProgressEvent) => void;
}): Promise<CapturedTurn[]> {
  const { cases, providers, repeats, runId, onProgress } = input;

  const preflight = await runPreflight(runId);
  const ctx = preflight.ctx as EvalContext;

  const turns: CapturedTurn[] = [];
  const total = cases.length * providers.length * repeats;

  for (const target of providers) {
    await withAgentConfig({ provider: target.provider, model: target.model, temperature: EVAL_TEMPERATURE }, async () => {
      for (const evalCase of cases) {
        for (let repeat = 0; repeat < repeats; repeat++) {
          const turn = await runNoToolCase({
            case: evalCase,
            provider: target.provider,
            model: target.model,
            repeat,
            runId,
            ctx,
          });
          turns.push(turn);
          const event: ProgressEvent = {
            provider: target.provider,
            caseId: evalCase.id,
            repeat,
            done: turns.length,
            total,
            turn,
          };
          console.log(progressLine(event));
          onProgress?.(event);
        }
      }
    });
  }

  return turns;
}