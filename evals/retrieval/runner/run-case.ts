import type { CapturedTurn, ProviderId } from "../../core/types";
import type { EvalCase } from "../dataset/schema";

import {
  classifyRun,
  computeLatency,
  extractRetrieval,
  extractToolCalls,
  KB_TOOL_NAME,
  readReply,
  readRun,
  sleep,
  snapshotVectorIndexScans,
  STATS_SETTLE_MS,
  waitForRun,
  waitForWebhook,
} from "./capture";
import { resetConversationForCase } from "./case-reset";
import { addInboundMessage } from "./highlevel-inbound";
import { HighLevelHttpError } from "./http";
import type { EvalContext } from "./setup";

export const WEBHOOK_TIMEOUT_MS = 45_000;

export type RunCaseInput = {
  case: EvalCase;
  provider: ProviderId;
  model: string;
  repeat: number;
  runId: string;
  ctx: EvalContext;
};

function emptyTurn(input: RunCaseInput, startedAt: string): CapturedTurn {
  return {
    caseId: input.case.id,
    provider: input.provider,
    model: input.model,
    repeat: input.repeat,
    startedAt,
    status: "failed",
    errorCode: null,
    infraError: false,
    infraErrorDetail: null,
    responseText: null,
    toolCalls: [],
    retrieval: { invoked: false, invocations: [] },
    vectorStore: { indexScanDelta: null, toolCallObserved: false },
    latency: { webhookToSendMs: null, turnMs: null, langfuseRootMs: null },
    trace: { messageId: null, conversationId: input.ctx.conversationId, agentRunId: null, langfuseTraceId: null },
  };
}

/** Reset -> baseline -> inbound -> webhook -> run -> settle -> capture. Never throws. */
export async function runCase(input: RunCaseInput): Promise<CapturedTurn> {
  const startedAt = new Date().toISOString();
  const turn = emptyTurn(input, startedAt);
  const { ctx } = input;

  try {
    await resetConversationForCase({
      conversationId: ctx.conversationId,
      contactId: ctx.contactId,
      locationId: ctx.locationId,
      caseId: input.case.id,
      provider: input.provider,
      runId: input.runId,
      history: input.case.history,
      repeat: input.repeat,
    });

    const scansBefore = await snapshotVectorIndexScans();

    let messageId: string;
    try {
      ({ messageId } = await addInboundMessage({
        locationId: ctx.locationId,
        conversationId: ctx.conversationId,
        contactId: ctx.contactId,
        message: input.case.input,
      }));
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        ...turn,
        status: err instanceof HighLevelHttpError ? "crm_rejected" : "failed",
        infraError: true,
        infraErrorDetail: `addInboundMessage failed: ${detail}`,
      };
    }
    turn.trace.messageId = messageId;

    const webhookAt = await waitForWebhook(messageId, WEBHOOK_TIMEOUT_MS);
    if (!webhookAt) {
      return {
        ...turn,
        status: "webhook_not_received",
        infraError: true,
        infraErrorDetail: `no webhook_events row for msg:${messageId} within ${WEBHOOK_TIMEOUT_MS / 1000}s (is the production server up and the ngrok URL registered in the HighLevel app?)`,
      };
    }

    const waited = await waitForRun(messageId);
    await sleep(STATS_SETTLE_MS);
    const scansAfter = await snapshotVectorIndexScans();
    // Re-read: langfuse_trace_id / finished_at may have been written after the first non-pending observation.
    const run = waited ? ((await readRun(waited.id)) ?? waited) : null;

    const classification = classifyRun(run);
    const reply = run && run.status !== "pending" ? await readReply(run) : null;
    const toolCalls = extractToolCalls(reply?.parts ?? null);

    return {
      ...turn,
      ...classification,
      responseText: reply?.body ?? null,
      toolCalls,
      retrieval: extractRetrieval(toolCalls),
      vectorStore: {
        indexScanDelta: scansBefore !== null && scansAfter !== null ? scansAfter - scansBefore : null,
        toolCallObserved: toolCalls.some((c) => c.toolName === KB_TOOL_NAME),
      },
      latency: computeLatency({ webhookAt, reply, run }),
      trace: {
        ...turn.trace,
        agentRunId: run?.id ?? null,
        langfuseTraceId: run?.langfuseTraceId ?? null,
      },
    };
  } catch (err) {
    return {
      ...turn,
      status: "failed",
      infraError: true,
      infraErrorDetail: `runner error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
