import { after } from "next/server";

import {
  appendAgentReplyToCache,
  appendInboundToCache,
  ensureConversationHydrated,
} from "@/lib/agent/conversation-cache";
import { getAgentConfig } from "@/lib/agent/config-store";
import { assembleTurnMessages, beginContactTurn, claimWebhookEvent } from "@/lib/agent/turn-context";
import { findConversationId, sendConversationMessage, type ConversationMessageType } from "@/lib/highlevel";
import { streamAgentTurn } from "@/lib/llm/runner";
import { verifyWebhookSignature } from "@/lib/verify";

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

  const chatWidgetId =
    typeof payload.chatWidgetId === "string" && payload.chatWidgetId.length > 0 ? payload.chatWidgetId : "n/a";
  console.log(
    `[webhook] spike fields conversationId=${conversationId ?? "n/a"} contactId=${contactId} chatWidgetId=${chatWidgetId} keys=${Object.keys(payload).join(",")}`,
  );

  const resolvedMessageId = messageId ?? webhookId ?? `inbound-${Date.now()}`;
  const dedupeKey = messageId ? `msg:${messageId}` : `wh:${resolvedMessageId}`;
  if (!(await claimWebhookEvent(dedupeKey))) {
    console.log(`[webhook] duplicate inbound event skipped (${dedupeKey})`);
    return Response.json({ duplicate: true });
  }

  const dateAdded = typeof payload.dateAdded === "string" ? payload.dateAdded : new Date().toISOString();
  const trimmedBody = body.trim();

  console.log(
    `[webhook] inbound ${replyType} from contact=${contactId} conv=${conversationId ?? "n/a"} msg=${resolvedMessageId}: ${trimmedBody}`,
  );

  after(async () => {
    const config = await getAgentConfig();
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

      if (turn.signal.aborted) {
        console.log(`[agent] turn ${turn.streamId} superseded before LLM for contact ${contactId}`);
        return;
      }

      const llmResult = await streamAgentTurn({
        config,
        messages,
        abortSignal: turn.signal,
      });

      if (!llmResult.ok) {
        if (llmResult.error.code === "aborted") {
          console.log(`[agent] turn ${turn.streamId} superseded by newer message for contact ${contactId}`);
          return;
        }

        console.error(
          `[agent] turn failed provider=${config.provider} model=${config.model} code=${llmResult.error.code} status=${llmResult.error.statusCode ?? "n/a"}: ${llmResult.error.rawMessage}`,
        );
        return;
      }

      if (turn.signal.aborted) {
        console.log(`[agent] turn ${turn.streamId} superseded after LLM for contact ${contactId}`);
        return;
      }

      const sendResult = await sendConversationMessage(locationId, contactId, replyType, llmResult.text);
      console.log(
        `[reply] provider=${config.provider} model=${config.model} (${llmResult.durationMs}ms) -> HighLevel:`,
        JSON.stringify(sendResult),
      );

      if ("skipped" in sendResult) {
        console.error(`[reply] delivery skipped: ${sendResult.skipped}`);
        return;
      }

      if (sendResult.status < 200 || sendResult.status >= 300) {
        console.error(`[reply] HighLevel rejected outbound reply (HTTP ${sendResult.status})`);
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
    } catch (err) {
      console.error("[webhook:after] unexpected turn error:", err);
    } finally {
      turn.release();
    }
  });

  return Response.json({ success: true });
}