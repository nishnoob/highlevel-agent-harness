import { after } from "next/server";

import { getAgentConfig } from "@/lib/agent/config-store";
import { beginContactTurn, claimWebhookEvent } from "@/lib/agent/turn-context";
import { recordInboundMessage } from "@/lib/conversations/ingest";
import { resolveConversationId, runAgentTurn } from "@/lib/harness/run-turn";
import { type ConversationMessageType } from "@/lib/highlevel";
import { releaseWebhookEvent } from "@/lib/db/webhooks";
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

  const resolvedConvId = await resolveConversationId(locationId, contactId, conversationId);
  if (!resolvedConvId) {
    console.error(`[webhook] no conversationId for contact=${contactId}; skipping turn`);
    return Response.json({ ignored: true, reason: "no_conversation_id" });
  }

  try {
    const ingest = await recordInboundMessage({
      conversationId: resolvedConvId,
      locationId,
      contactId,
      messageId: resolvedMessageId,
      body: trimmedBody,
      dateAdded,
      channel: replyType,
    });
    if (ingest.duplicate) {
      console.log(`[webhook] duplicate message row skipped msg=${resolvedMessageId}`);
      return Response.json({ duplicate: true });
    }
  } catch (err) {
    console.error("[webhook] ingest failed:", err);
    await releaseWebhookEvent(dedupeKey);
    return Response.json({ error: "ingest_failed" }, { status: 500 });
  }

  console.log(
    `[webhook] inbound ${replyType} from contact=${contactId} conv=${resolvedConvId} msg=${resolvedMessageId}: ${trimmedBody}`,
  );

  after(async () => {
    const config = await getAgentConfig();
    const turn = beginContactTurn(contactId, resolvedMessageId);

    try {
      await runAgentTurn({
        locationId,
        contactId,
        conversationId: resolvedConvId,
        trigger: {
          id: resolvedMessageId,
          body: trimmedBody,
          dateAdded,
        },
        replyType,
        config,
        abortSignal: turn.signal,
      });
    } catch (err) {
      console.error("[webhook:after] unexpected turn error:", err);
    } finally {
      turn.release();
    }
  });

  return Response.json({ success: true });
}