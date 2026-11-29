import { after } from "next/server";

import {
  appendAgentReplyToCache,
  appendInboundToCache,
  ensureConversationHydrated,
} from "@/lib/agent/conversation-cache";
import { getAgentConfig } from "@/lib/agent/config-store";
import { assembleTurnMessages, beginContactTurn, claimWebhookEvent } from "@/lib/agent/turn-context";
import { publish } from "@/lib/chat-hub";
import { findConversationId, sendConversationMessage, type ConversationMessageType } from "@/lib/highlevel";
import { streamAgentTurn } from "@/lib/llm/runner";
import { verifyWebhookSignature } from "@/lib/verify";

// Maps HighLevel inbound messageType values (e.g. "TYPE_SMS", "TYPE_LIVE_CHAT") to Conversations API message types.
const CHANNEL_MAP: Record<string, ConversationMessageType> = {
  LIVECHAT: "Live_Chat",
  WEBCHAT: "Live_Chat",
  SMS: "SMS",
  EMAIL: "Email",
  WHATSAPP: "WhatsApp",
  FB: "FB",
  FACEBOOK: "FB",
  IG: "IG",
  INSTAGRAM: "IG",
};

// Reply on the same channel the customer used. Returns undefined for channels we don't handle.
function replyTypeFor(payload: Record<string, unknown>): ConversationMessageType | undefined {
  if (typeof payload.chatWidgetId === "string" && payload.chatWidgetId.length > 0) return "Live_Chat";
  if (typeof payload.messageType !== "string" || !payload.messageType) return undefined;
  const key = payload.messageType
    .toUpperCase()
    .replace(/^TYPE_/, "")
    .replace(/[_\-\s]/g, "");
  return CHANNEL_MAP[key];
}

export async function POST(req: Request) {
  const rawBody = await req.text();

  if (process.env.SKIP_WEBHOOK_VERIFY === "true") {
    console.warn("[webhook] SKIP_WEBHOOK_VERIFY=true - signature NOT verified");
  } else {
    const v = verifyWebhookSignature(rawBody, req.headers);
    if (!v.ok) {
      console.error(`[webhook] invalid signature: ${v.reason}`);
      return Response.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    console.error("[webhook] body is not valid JSON");
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { type, direction, contactId, conversationId, locationId, body, messageType, messageId, webhookId } =
    payload as Record<string, string | undefined>;

  if (type !== "InboundMessage" || direction !== "inbound") {
    console.log(`[webhook] ignored (type=${type}, direction=${direction})`);
    return Response.json({ ignored: true });
  }

  const replyType = replyTypeFor(payload);
  if (!replyType) {
    console.log(`[webhook] ignored (unsupported messageType=${messageType ?? "n/a"})`);
    return Response.json({ ignored: true });
  }
  if (!contactId || !locationId || !body?.trim()) {
    console.error("[webhook] inbound payload missing contactId, locationId, or body");
    return Response.json({ ignored: true });
  }

  const resolvedMessageId = messageId ?? webhookId ?? `inbound-${Date.now()}`;
  const dedupeKey = messageId ? `msg:${messageId}` : `wh:${resolvedMessageId}`;
  if (!claimWebhookEvent(dedupeKey)) {
    console.log(`[webhook] duplicate inbound event skipped (${dedupeKey})`);
    return Response.json({ duplicate: true });
  }

  const dateAdded = typeof payload.dateAdded === "string" ? payload.dateAdded : new Date().toISOString();
  const trimmedBody = body.trim();

  console.log(
    `[webhook] inbound ${replyType} from contact=${contactId} conv=${conversationId ?? "n/a"} msg=${resolvedMessageId}: ${trimmedBody}`,
  );

  publish(contactId, {
    type: "user.message",
    messageId: resolvedMessageId,
    body,
    dateAdded,
  });

  // Acknowledge 200 OK immediately so HighLevel does not retry while the LLM streams.
  after(async () => {
    const config = getAgentConfig();
    let resolvedConversationId = conversationId;

    if (!resolvedConversationId) {
      const found = await findConversationId(locationId, contactId);
      if (!("error" in found) && found.conversationId) {
        resolvedConversationId = found.conversationId;
      }
    }

    if (resolvedConversationId) {
      await ensureConversationHydrated(locationId, resolvedConversationId);
      appendInboundToCache(resolvedConversationId, {
        messageId: resolvedMessageId,
        body: trimmedBody,
        dateAdded,
      });
    }

    const turn = beginContactTurn(contactId, resolvedMessageId);

    const publishSupersededIfAborted = () => {
      if (!turn.signal.aborted) return false;
      publish(contactId, { type: "agent.superseded", streamId: turn.streamId });
      return true;
    };

    try {
      const messages = await assembleTurnMessages({
        locationId,
        contactId,
        conversationId: resolvedConversationId,
        trigger: {
          messageId: resolvedMessageId,
          body,
          dateAdded,
        },
      });

      if (publishSupersededIfAborted()) return;

      const llmResult = await streamAgentTurn({
        config,
        messages,
        abortSignal: turn.signal,
        onStart() {
          publish(contactId, {
            type: "agent.start",
            streamId: turn.streamId,
            provider: config.provider,
            model: config.model,
          });
        },
        onDelta(delta) {
          publish(contactId, {
            type: "agent.delta",
            streamId: turn.streamId,
            delta,
          });
        },
      });

      if (!llmResult.ok) {
        if (llmResult.error.code === "aborted") {
          console.log(`[agent] turn ${turn.streamId} superseded by newer message for contact ${contactId}`);
          publish(contactId, { type: "agent.superseded", streamId: turn.streamId });
          return;
        }

        console.error(
          `[agent] turn failed provider=${config.provider} model=${config.model} code=${llmResult.error.code} status=${llmResult.error.statusCode ?? "n/a"}: ${llmResult.error.rawMessage}`,
        );

        // Keep HighLevel CRM transcript clean: only emit error to the custom UI over SSE.
        publish(contactId, {
          type: "agent.error",
          streamId: turn.streamId,
          code: llmResult.error.code,
          message: llmResult.error.userMessage,
          isRetryable: llmResult.error.isRetryable,
        });
        return;
      }

      if (publishSupersededIfAborted()) return;

      const sendResult = await sendConversationMessage(locationId, contactId, replyType, llmResult.text);
      console.log(
        `[reply] provider=${config.provider} model=${config.model} (${llmResult.durationMs}ms) -> HighLevel:`,
        JSON.stringify(sendResult),
      );

      if ("skipped" in sendResult) {
        publish(contactId, {
          type: "agent.error",
          streamId: turn.streamId,
          code: "highlevel_send_failed",
          message: `Generated reply could not be delivered to HighLevel: ${sendResult.skipped}`,
          isRetryable: false,
        });
        return;
      }

      if (sendResult.status < 200 || sendResult.status >= 300) {
        publish(contactId, {
          type: "agent.error",
          streamId: turn.streamId,
          code: "highlevel_send_failed",
          message: `HighLevel rejected the outbound reply (HTTP ${sendResult.status}).`,
          isRetryable: true,
        });
        return;
      }

      const replyBody = sendResult.body as Record<string, unknown> | string | undefined;
      const replyMessageId =
        replyBody && typeof replyBody === "object" && "messageId" in replyBody
          ? String(replyBody.messageId)
          : `agent-${resolvedMessageId}`;
      const replyDateAdded = new Date().toISOString();

      if (resolvedConversationId) {
        appendAgentReplyToCache(resolvedConversationId, {
          id: replyMessageId,
          body: llmResult.text,
          dateAdded: replyDateAdded,
        });
      }

      if (publishSupersededIfAborted()) return;

      publish(contactId, {
        type: "agent.done",
        streamId: turn.streamId,
        messageId: replyMessageId,
        body: llmResult.text,
        dateAdded: replyDateAdded,
      });
    } catch (err) {
      console.error("[webhook:after] unexpected turn error:", err);
      if (!turn.signal.aborted) {
        publish(contactId, {
          type: "agent.error",
          streamId: turn.streamId,
          code: "unknown",
          message: "An unexpected server error occurred while generating the reply.",
          isRetryable: true,
        });
      } else {
        publish(contactId, { type: "agent.superseded", streamId: turn.streamId });
      }
    } finally {
      turn.release();
    }
  });

  return Response.json({ success: true });
}