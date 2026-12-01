import type { ModelMessage } from "ai";

import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import { BUSINESS_TIMEZONE } from "@/lib/business-timezone";
import { finalizeRun, insertPendingRun, setLangfuseTraceId, setRunAssembly } from "@/lib/db/agent-runs";
import { isConversationHandedOver, markConversationHandedOver } from "@/lib/db/conversations";
import { getContact } from "@/lib/crm/contacts";
import { syncSessionUrlToContact } from "@/lib/crm/session-link";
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
import { ensureSkillsRegistered, resolveForTurn } from "@/lib/skills";
import type { HandoverIntent } from "@/lib/skills/types";
import { assembleTurnContext } from "@/lib/memory/assembler";
import { withAgentTurnTrace, type WebhookInboundTrace } from "@/lib/observability";
import { log } from "@/lib/logger";
import { withSpan } from "@/lib/observability/with-span";
import type { NormalizedTokenUsage, TurnTrigger } from "@/lib/memory/types";

const WINDOW_VERSION = 1;

function buildDateTimeInstructionBlock(now: Date, timeZone: string): string {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(now);
  return `Current date and time: ${formatted} IST.`;
}

/**
 * Tells the agent which name/email the CRM already has, so it does not ask the customer for details on file.
 * Returns "" when the lookup fails; the agent then falls back to asking, which is the safe default.
 */
async function buildContactDetailsInstructionBlock(locationId: string, contactId: string): Promise<string> {
  const result = await getContact(locationId, contactId);
  if ("error" in result) {
    log.warn("harness", "contact details lookup failed; prompt omits stored details", { error: result.error });
    return "";
  }
  const name = result.contact.contactName?.trim() || "not on file";
  const email = result.contact.contactEmail?.trim() || "not on file";
  return [
    "Customer details on file in the CRM:",
    `- Name: ${name}`,
    `- Email: ${email}`,
    'Treat these as already known. Do not ask the customer for a field that is listed here. Ask only for a field marked "not on file", and only when booking needs it.',
  ].join("\n");
}

function messageHasToolParts(messages: ModelMessage[]): boolean {
  for (const message of messages) {
    if (message.role === "tool") return true;
    if (message.role === "assistant" && Array.isArray(message.content)) {
      if (message.content.some((part) => part.type === "tool-call")) return true;
    }
  }
  return false;
}

export type RunAgentTurnParams = {
  locationId: string;
  contactId: string;
  conversationId: string;
  trigger: TurnTrigger;
  replyType: ConversationMessageType;
  config: AgentHarnessConfig;
  abortSignal?: AbortSignal;
  /** Root `webhook.inbound` trace started by the webhook handler; the turn nests under it. */
  inbound?: WebhookInboundTrace;
};

export async function runAgentTurn(params: RunAgentTurnParams): Promise<void> {
  const { locationId, contactId, conversationId, trigger, replyType, config, abortSignal, inbound } = params;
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
        inbound,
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

        const handoverRef: { current: HandoverIntent | null } = { current: null };

        try {
          if (abortSignal?.aborted) {
            status = "aborted";
            return;
          }

          if (await isConversationHandedOver(conversationId)) {
            status = "aborted";
            errorCode = "handed_over";
            return;
          }

          await ensureContact(locationId, conversationId);
          await syncSessionUrlToContact({ locationId, contactId, conversationId });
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

          const turnNow = new Date();
          ensureSkillsRegistered();

          let skillTools: Awaited<ReturnType<typeof resolveForTurn>>["tools"] | undefined;
          let skillActiveTools: string[] | undefined;
          let skillToolsContext: Record<string, unknown> | undefined;
          let skillPrepareStep: Awaited<ReturnType<typeof resolveForTurn>>["prepareStep"] | undefined;
          let skillInstructions = "";

          try {
            const resolved = await resolveForTurn({
              locationId,
              contactId,
              conversationId,
              runId: activeRunId,
              now: turnNow,
              onHandover: (intent) => {
                handoverRef.current = intent;
              },
            });
            skillInstructions = resolved.instructions;
            skillPrepareStep = resolved.prepareStep;
            if (Object.keys(resolved.tools).length > 0) {
              skillTools = resolved.tools;
              skillActiveTools = resolved.activeTools;
              skillToolsContext = resolved.toolsContext;
            }
          } catch (err) {
            log.error("harness", "skill registry resolve failed", { err });
          }

          const contactDetailsBlock = await buildContactDetailsInstructionBlock(locationId, contactId);

          const instructionsSuffix = [
            buildDateTimeInstructionBlock(turnNow, BUSINESS_TIMEZONE),
            contactDetailsBlock,
            skillInstructions,
          ]
            .filter((block) => block.trim().length > 0)
            .join("\n\n");

          const llmResult = await streamAgentTurn({
            config,
            messages: context.messages,
            abortSignal,
            ...(skillTools
              ? {
                  tools: skillTools,
                  activeTools: skillActiveTools,
                  toolsContext: skillToolsContext,
                  ...(skillPrepareStep ? { prepareStep: skillPrepareStep } : {}),
                }
              : {}),
            ...(instructionsSuffix ? { instructionsSuffix } : {}),
          });
          tokenUsage = llmResult.usage;

          let replyText: string | null = null;
          let replyResponseMessages: ModelMessage[] | undefined;

          if (llmResult.ok) {
            replyText = llmResult.text;
            if (llmResult.responseMessages && messageHasToolParts(llmResult.responseMessages)) {
              replyResponseMessages = llmResult.responseMessages;
            }
          } else {
            errorCode = llmResult.error.code;
            status = llmResult.error.code === "aborted" ? "aborted" : "failed";
            if (status === "aborted") {
              return;
            }
            if (handoverRef.current) {
              replyText = handoverRef.current.fallbackFinalMessage;
              log.warn("harness", "using handover fallback after llm failure", {
                code: llmResult.error.code,
              });
            } else {
              log.error("harness", "llm failed", {
                provider: config.provider,
                model: config.model,
                code: llmResult.error.code,
              });
              return;
            }
          }

          if (abortSignal?.aborted) {
            status = "aborted";
            return;
          }

          if (!replyText?.trim()) {
            if (handoverRef.current) {
              replyText = handoverRef.current.fallbackFinalMessage;
            } else {
              errorCode = "empty_response";
              status = "failed";
              return;
            }
          }

          const sendResult = await withSpan(
            "highlevel.send_message",
            { method: "POST", path: "/conversations/messages" },
            () => sendConversationMessage(locationId, contactId, replyType, replyText),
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
            log.error("harness", "reply skipped", { reason: sendResult.skipped });
            return;
          }

          if (sendResult.status < 200 || sendResult.status >= 300) {
            errorCode = "crm_rejected";
            status = "failed";
            log.error("harness", "HighLevel rejected reply", { httpStatus: sendResult.status });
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
            replyBody: replyText,
            channel: replyType,
            messageId: parsed.messageId,
            dateAdded: parsed.dateAdded,
            ...(replyResponseMessages ? { parts: replyResponseMessages } : {}),
          });

          if (replyIdMissing) {
            errorCode = "reply_id_missing";
          }

          if (handoverRef.current) {
            await markConversationHandedOver(conversationId, {
              reason: handoverRef.current.reason,
              summary: handoverRef.current.summary,
              ownerId: handoverRef.current.ownerId,
              ownerName: handoverRef.current.ownerName,
            });
          }

          status = "completed";
          trace.setOutput(replyText);
          const totalMs = Date.now() - startedAt;
          log.info("run", "turn completed", {
            id: runId,
            status,
            provider: config.provider,
            model: config.model,
            ms: totalMs,
            tokens: tokenUsage ? `${tokenUsage.inputTokens}+${tokenUsage.outputTokens}` : "n/a",
          });
        } catch (err) {
          errorCode = "unexpected";
          status = "failed";
          log.error("harness", "unexpected turn error", { err });
        } finally {
          finishTrace();
        }
      },
    );
  } catch (err) {
    errorCode = "unexpected";
    status = "failed";
    log.error("harness", "unexpected turn error", { err });
  } finally {
    if (runId) {
      await finalizeRun({
        id: runId,
        status,
        errorCode,
      }).catch((err) => log.error("harness", "finalize run failed", { err }));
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
    log.warn("webhook", "findConversationId failed", { error: found.error });
    return null;
  }
  return found.conversationId;
}