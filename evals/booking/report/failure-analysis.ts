import type { ToolInvocation } from "../../core/types";
import type { BookingCaseResult } from "../types";
import type { BookingFailure } from "./types";

function toolStatus(tc: ToolInvocation): string | null {
  const out = tc.output;
  if (out && typeof out === "object" && out !== null && "status" in out) {
    const s = (out as Record<string, unknown>).status;
    return typeof s === "string" ? s : null;
  }
  return null;
}

function pickStepExcerpt(cr: BookingCaseResult): BookingFailure["stepExcerpt"] {
  const step = cr.turn.steps[cr.turn.steps.length - 1] ?? {
    stepIndex: 0,
    customerMessage: "",
    responseText: null,
    toolCalls: [],
  };
  return {
    stepIndex: step.stepIndex,
    customerMessage: step.customerMessage,
    responseText: step.responseText,
    toolCalls: step.toolCalls.map((tc) => ({ name: tc.toolName, status: toolStatus(tc) })),
  };
}

function collectTraceIds(cr: BookingCaseResult): BookingFailure["traceIds"] {
  const langfuseTraceIds: string[] = [];
  const agentRunIds: string[] = [];
  const messageIds: string[] = [];
  for (const step of cr.turn.steps) {
    if (step.langfuseTraceId) langfuseTraceIds.push(step.langfuseTraceId);
    if (step.agentRunId) agentRunIds.push(step.agentRunId);
    if (step.messageId) messageIds.push(step.messageId);
  }
  return { langfuseTraceIds, agentRunIds, messageIds };
}

function sortFailures(failures: BookingFailure[]): BookingFailure[] {
  return [...failures].sort(
    (a, b) =>
      a.provider.localeCompare(b.provider) ||
      a.category.localeCompare(b.category) ||
      a.caseId.localeCompare(b.caseId) ||
      a.score.localeCompare(b.score),
  );
}

export function buildFailures(caseResults: BookingCaseResult[]): BookingFailure[] {
  const failures: BookingFailure[] = [];

  for (const cr of caseResults) {
    if (cr.turn.infraError) continue;

    for (const score of cr.scores) {
      if (score.pass !== false) continue;
      failures.push({
        caseId: cr.case.id,
        provider: cr.turn.provider,
        model: cr.turn.model,
        category: cr.case.category,
        score: score.name,
        reason: score.reason,
        stepExcerpt: pickStepExcerpt(cr),
        traceIds: collectTraceIds(cr),
      });
    }
  }

  return sortFailures(failures);
}