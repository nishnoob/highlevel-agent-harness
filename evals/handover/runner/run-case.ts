import type { ProviderId } from "../../core/types";
import type { CrmState, ExpectedCrm, HandoverCase, HandoverTurn } from "../types";

import {
  classifyRun,
  computeLatency,
  extractHandoverCall,
  extractToolCalls,
  HANDOVER_TOOL_NAME,
  readHandoverDbState,
  readReply,
  readRun,
  sleep,
  STATS_SETTLE_MS,
  waitForRun,
  waitForWebhook,
} from "./capture";
import { ensureContactClean, readCrmStateSettled, type CrmContext } from "./crm";
import { runFollowUpProbe } from "./follow-up";
import { resetConversationForCase } from "../../retrieval/runner/case-reset";
import { addInboundMessage } from "../../retrieval/runner/highlevel-inbound";
import { HighLevelHttpError } from "../../retrieval/runner/http";
import type { EvalContext } from "../../retrieval/runner/setup";

export const WEBHOOK_TIMEOUT_MS = 45_000;

export type RunHandoverCaseInput = {
  case: HandoverCase;
  provider: ProviderId;
  model: string;
  repeat: number;
  runId: string;
  ctx: EvalContext;
  expectedCrm: ExpectedCrm;
};

function emptyHandoverDb() {
  return {
    handedOverAt: null,
    reason: null,
    summary: null,
    ownerId: null,
    ownerName: null,
  };
}

function emptyTurn(input: RunHandoverCaseInput, startedAt: string): HandoverTurn {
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
    handoverCall: null,
    db: emptyHandoverDb(),
    crmBefore: null,
    crmAfter: null,
    expectedCrm: input.expectedCrm,
    followUp: null,
    latency: { webhookToSendMs: null, turnMs: null },
    trace: {
      messageId: null,
      conversationId: input.ctx.conversationId,
      agentRunId: null,
      langfuseTraceId: null,
    },
  };
}

/** Reset -> CRM clean -> inbound -> webhook -> run -> DB/CRM capture -> optional follow-up. Never throws. */
export async function runHandoverCase(input: RunHandoverCaseInput): Promise<HandoverTurn> {
  const startedAt = new Date().toISOString();
  const turn = emptyTurn(input, startedAt);
  const { ctx, case: evalCase, expectedCrm } = input;
  const crmCtx: CrmContext = { locationId: ctx.locationId, contactId: ctx.contactId };

  try {
    await resetConversationForCase({
      conversationId: ctx.conversationId,
      contactId: ctx.contactId,
      locationId: ctx.locationId,
      caseId: evalCase.id,
      provider: input.provider,
      runId: input.runId,
      history: evalCase.history,
      repeat: input.repeat,
    });

    const clean = await ensureContactClean(crmCtx, expectedCrm);
    if (!clean.clean) {
      return {
        ...turn,
        status: "failed",
        infraError: true,
        infraErrorDetail: `CRM cleanup failed: ${clean.detail ?? "contact not clean"}`,
      };
    }
    turn.crmBefore = clean.state;

    let messageId: string;
    try {
      ({ messageId } = await addInboundMessage({
        locationId: ctx.locationId,
        conversationId: ctx.conversationId,
        contactId: ctx.contactId,
        message: evalCase.input,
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
    const run = waited ? ((await readRun(waited.id)) ?? waited) : null;

    const classification = classifyRun(run);
    const reply = run && run.status !== "pending" ? await readReply(run) : null;
    const toolCalls = extractToolCalls(reply?.parts ?? null);
    const handoverCall = extractHandoverCall(toolCalls);
    const db = await readHandoverDbState(ctx.conversationId);

    const shouldHaveFired = toolCalls.some((c) => c.toolName === HANDOVER_TOOL_NAME);
    let crmAfter: CrmState | null = null;
    try {
      crmAfter = await readCrmStateSettled(crmCtx, expectedCrm, shouldHaveFired);
    } catch {
      crmAfter = null;
    }

    let followUp = null;
    if (evalCase.followUp && db.handedOverAt) {
      followUp = await runFollowUpProbe({ ctx, message: evalCase.followUp });
    }

    return {
      ...turn,
      ...classification,
      responseText: reply?.body ?? null,
      toolCalls,
      handoverCall,
      db,
      crmAfter,
      followUp,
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