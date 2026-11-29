import type { ModelMessage } from "ai";

import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { finalizeTrace, insertEarlyPendingTrace, updatePendingTraceAssembly } from "@/lib/db/traces";
import { assembleTurnContext } from "@/lib/memory/assembler";
import { findConversationId, sendConversationMessage, type ConversationMessageType } from "@/lib/highlevel";
import { TraceBuilder } from "@/lib/harness/trace";
import { streamAgentTurn } from "@/lib/llm/runner";
import type { NormalizedTokenUsage, TurnReply, TurnTrigger } from "@/lib/trace-types";

export type RunAgentTurnParams = {
  locationId: string;
  contactId: string;
  conversationId?: string;
  trigger: TurnTrigger;
  replyType: ConversationMessageType;
  config: AgentHarnessConfig;
  abortSignal?: AbortSignal;
};

export async function runAgentTurn(params: RunAgentTurnParams): Promise<void> {
  const { locationId, contactId, trigger, replyType, config, abortSignal } = params;
  const startedAt = Date.now();
  const traceBuilder = new TraceBuilder();

  let conversationId = params.conversationId;
  if (!conversationId) {
    const found = await findConversationId(locationId, contactId);
    if (!("error" in found) && found.conversationId) {
      conversationId = found.conversationId;
    }
  }

  if (!conversationId) {
    console.warn(`[harness] no conversationId for contact=${contactId}; skipping trace-backed turn`);
    const messages: ModelMessage[] = [{ role: "user", content: trigger.body }];
    const llmResult = await streamAgentTurn({ config, messages, abortSignal });
    if (!llmResult.ok) {
      if (llmResult.error.code !== "aborted") {
        console.error(`[harness] llm failed without conversation: ${llmResult.error.rawMessage}`);
      }
      return;
    }
    if (abortSignal?.aborted) return;
    await sendConversationMessage(locationId, contactId, replyType, llmResult.text);
    return;
  }

  let traceId: string | null = null;
  let reply: TurnReply | null = null;
  let status: "completed" | "failed" | "aborted" = "failed";
  let errorCode: string | null = null;
  let tokenUsage: NormalizedTokenUsage | null = null;

  try {
    traceId = await insertEarlyPendingTrace({
      conversationId,
      locationId,
      contactId,
      provider: config.provider,
      model: config.model,
      trigger,
    });

    if (abortSignal?.aborted) {
      status = "aborted";
      return;
    }

    const context = await assembleTurnContext({
      locationId,
      conversationId,
      trigger,
    });
    traceBuilder.setContextMs(context.timings.contextMs);
    traceBuilder.setWindowSource(context.source);
    const assembledPrompt = TraceBuilder.buildAssembledPrompt(
      config,
      TraceBuilder.modelMessagesToPromptTrace(context.messages),
    );

    await updatePendingTraceAssembly(traceId, {
      windowMessages: context.historyWindow,
      windowSource: context.source,
      assembledPrompt,
    });

    if (abortSignal?.aborted) {
      status = "aborted";
      return;
    }

    const llmResult = await streamAgentTurn({
      config,
      messages: context.messages,
      abortSignal,
    });
    traceBuilder.setLlmMs(llmResult.durationMs);
    tokenUsage = llmResult.usage;

    if (!llmResult.ok) {
      errorCode = llmResult.error.code;
      status = llmResult.error.code === "aborted" ? "aborted" : "failed";
      if (status !== "aborted") {
        console.error(
          `[harness] llm failed provider=${config.provider} model=${config.model} code=${llmResult.error.code}`,
        );
      }
      return;
    }

    if (abortSignal?.aborted) {
      status = "aborted";
      return;
    }

    const sendStarted = Date.now();
    const sendResult = await sendConversationMessage(locationId, contactId, replyType, llmResult.text);
    traceBuilder.addCrmCall({
      method: "POST",
      path: "/conversations/messages",
      status: "skipped" in sendResult ? 0 : sendResult.status,
      durationMs: Date.now() - sendStarted,
      payload: "skipped" in sendResult ? { skipped: sendResult.skipped } : { status: sendResult.status },
    });

    if ("skipped" in sendResult) {
      errorCode = "crm_skipped";
      status = "failed";
      console.error(`[harness] reply skipped: ${sendResult.skipped}`);
      return;
    }

    if (sendResult.status < 200 || sendResult.status >= 300) {
      errorCode = "crm_rejected";
      status = "failed";
      console.error(`[harness] HighLevel rejected reply (HTTP ${sendResult.status})`);
      return;
    }

    const replyBody = sendResult.body as Record<string, unknown> | string | undefined;
    const replyMessageId =
      replyBody && typeof replyBody === "object" && "messageId" in replyBody
        ? String(replyBody.messageId)
        : `agent-${trigger.id}`;

    reply = { id: replyMessageId, body: llmResult.text };
    status = "completed";
    console.log(
      `[reply] provider=${config.provider} model=${config.model} trace=${traceId} (${llmResult.durationMs}ms) -> HighLevel`,
    );
  } catch (err) {
    errorCode = "unexpected";
    status = "failed";
    console.error("[harness] unexpected turn error:", err);
  } finally {
    if (traceId) {
      await finalizeTrace({
        id: traceId,
        status,
        reply,
        usage: tokenUsage,
        timings: traceBuilder.buildTimings(startedAt),
        crmCalls: traceBuilder.getCrmCalls(),
        errorCode,
      }).catch((err) => console.error("[harness] finalize trace failed:", err));
    }
  }
}