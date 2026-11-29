import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { finalizeRun, insertPendingRun, setLangfuseTraceId, setRunAssembly } from "@/lib/db/agent-runs";
import {
  ensureBackfilled,
  ensureContact,
  recordAgentReply,
} from "@/lib/conversations/ingest";
import {
  findConversationId,
  parseSendMessageResponse,
  sendConversationMessage,
  type ConversationMessageType,
} from "@/lib/highlevel";
import { streamAgentTurn } from "@/lib/llm/runner";
import { assembleTurnContext } from "@/lib/memory/assembler";
import { withAgentTurnTrace } from "@/lib/observability";
import { withSpan } from "@/lib/observability/with-span";
import type { NormalizedTokenUsage, TurnTrigger } from "@/lib/memory/types";

const WINDOW_VERSION = 1;

export type RunAgentTurnParams = {
  locationId: string;
  contactId: string;
  conversationId: string;
  trigger: TurnTrigger;
  replyType: ConversationMessageType;
  config: AgentHarnessConfig;
  abortSignal?: AbortSignal;
};

export async function runAgentTurn(params: RunAgentTurnParams): Promise<void> {
  const { locationId, contactId, conversationId, trigger, replyType, config, abortSignal } = params;
  const startedAt = Date.now();

  let runId: string | null = null;
  let status: "completed" | "failed" | "aborted" = "failed";
  let errorCode: string | null = null;
  let tokenUsage: NormalizedTokenUsage | null = null;

  try {
    runId = await insertPendingRun({
      conversationId,
      locationId,
      contactId,
      triggerMessageId: trigger.id,
      provider: config.provider,
      model: config.model,
    });

    await withAgentTurnTrace(
      {
        conversationId,
        agentRunId: runId,
        contactId,
        locationId,
        triggerMessageId: trigger.id,
        windowVersion: WINDOW_VERSION,
        triggerText: trigger.body,
      },
      async (trace) => {
        const activeRunId = runId as string;
        if (trace.traceId) {
          await setLangfuseTraceId(activeRunId, trace.traceId);
        }

        const finishTrace = () => {
          if (status === "completed") return;
          if (status === "aborted" || status === "failed") {
            trace.markError(errorCode ?? status);
          }
        };

        try {
          if (abortSignal?.aborted) {
            status = "aborted";
            return;
          }

          await ensureContact(locationId, conversationId);
          await withSpan("highlevel.backfill", { conversation_id: conversationId }, () =>
            ensureBackfilled(locationId, conversationId),
          );

          const context = await withSpan(
            "context.assemble",
            {
              trigger_message_id: trigger.id,
              cutoff_message_id: trigger.id,
              source: "messages_db",
            },
            () =>
              assembleTurnContext({
                conversationId,
                trigger,
                runId: activeRunId,
              }),
            (result) => ({ window_size: result.windowSize }),
          );
          await setRunAssembly(activeRunId, {
            windowSize: context.windowSize,
            windowVersion: WINDOW_VERSION,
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

          const sendResult = await withSpan(
            "highlevel.send_message",
            { method: "POST", path: "/conversations/messages" },
            () => sendConversationMessage(locationId, contactId, replyType, llmResult.text),
            (result, durationMs) => {
              if ("skipped" in result) {
                return { http_status: 0, skipped: result.skipped, duration_ms: durationMs };
              }
              return { http_status: result.status, duration_ms: durationMs };
            },
          );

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

          const parsed =
            typeof sendResult.body === "object" && sendResult.body !== null
              ? parseSendMessageResponse(sendResult.status, sendResult.body as Record<string, unknown>)
              : parseSendMessageResponse(sendResult.status, undefined);

          const { replyIdMissing } = await recordAgentReply({
            runId: activeRunId,
            conversationId,
            triggerMessageId: trigger.id,
            replyBody: llmResult.text,
            channel: replyType,
            messageId: parsed.messageId,
            dateAdded: parsed.dateAdded,
          });

          if (replyIdMissing) {
            errorCode = "reply_id_missing";
          }

          status = "completed";
          trace.setOutput(llmResult.text);
          const totalMs = Date.now() - startedAt;
          console.log(
            `[run] id=${runId} status=${status} provider=${config.provider} model=${config.model} ${totalMs}ms tokens=${tokenUsage ? `${tokenUsage.inputTokens}+${tokenUsage.outputTokens}` : "n/a"}`,
          );
        } catch (err) {
          errorCode = "unexpected";
          status = "failed";
          console.error("[harness] unexpected turn error:", err);
        } finally {
          finishTrace();
        }
      },
    );
  } catch (err) {
    errorCode = "unexpected";
    status = "failed";
    console.error("[harness] unexpected turn error:", err);
  } finally {
    if (runId) {
      await finalizeRun({
        id: runId,
        status,
        errorCode,
      }).catch((err) => console.error("[harness] finalize run failed:", err));
    }
  }
}

export async function resolveConversationId(
  locationId: string,
  contactId: string,
  conversationId?: string,
): Promise<string | null> {
  if (conversationId) return conversationId;
  const found = await findConversationId(locationId, contactId);
  if ("error" in found) {
    console.warn(`[webhook] findConversationId failed: ${found.error}`);
    return null;
  }
  return found.conversationId;
}