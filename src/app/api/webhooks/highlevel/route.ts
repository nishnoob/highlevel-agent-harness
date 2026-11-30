import { after } from "next/server";

import { getAgentConfig } from "@/lib/agent/config-store";
import { beginContactTurn, claimWebhookEvent } from "@/lib/agent/turn-context";
import { isConversationHandedOver } from "@/lib/db/conversations";
import { recordInboundMessage } from "@/lib/conversations/ingest";
import { resolveConversationId, runAgentTurn } from "@/lib/harness/run-turn";
import { type ConversationMessageType } from "@/lib/highlevel";
import { releaseWebhookEvent } from "@/lib/db/webhooks";
import { log } from "@/lib/logger";
import { startWebhookInboundTrace, type WebhookInboundTrace } from "@/lib/observability";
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

async function responseBody(res: Response): Promise<unknown> {
  return res
    .clone()
    .json()
    .catch(() => null);
}

export async function POST(req: Request) {
  // Root of the trace: starts at webhook receipt and ends when the turn it schedules finishes
  // (or immediately, if the request is ignored / deduped / rejected).
  const inbound = await startWebhookInboundTrace({ receivedAt: Date.now() });
  try {
    const response = await handleInboundWebhook(req, inbound);
    if (!inbound.isScheduled()) {
      inbound.end({
        output: await responseBody(response),
        metadata: { http_status: response.status },
      });
    }
    return response;
  } catch (err) {
    inbound.end({
      level: "ERROR",
      statusMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

async function handleInboundWebhook(req: Request, inbound: WebhookInboundTrace): Promise<Response> {
  const rawBody = await req.text();

  if (process.env.SKIP_WEBHOOK_VERIFY === "true") {
    log.warn("webhook", "SKIP_WEBHOOK_VERIFY=true - signature NOT verified");
  } else {
    const v = verifyWebhookSignature(rawBody, req.headers);
    if (!v.ok) {
      log.error("webhook", "invalid signature", { reason: v.reason });
      return Response.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    log.error("webhook", "body is not valid JSON");
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { type, direction, contactId, conversationId, locationId, body, messageType, messageId, webhookId } =
    payload as Record<string, string | undefined>;

  if (type !== "InboundMessage" || direction !== "inbound") {
    log.info("webhook", "ignored", { type, direction });
    return Response.json({ ignored: true });
  }

  const replyType = replyTypeFor(payload);
  if (!replyType) {
    log.info("webhook", "ignored unsupported messageType", { messageType: messageType ?? "n/a" });
    return Response.json({ ignored: true });
  }
  if (!contactId || !locationId || !body?.trim()) {
    log.error("webhook", "inbound payload missing contactId, locationId, or body");
    return Response.json({ ignored: true });
  }

  const chatWidgetId =
    typeof payload.chatWidgetId === "string" && payload.chatWidgetId.length > 0 ? payload.chatWidgetId : "n/a";
  log.debug("webhook", "spike fields", {
    conversationId: conversationId ?? "n/a",
    contactId,
    chatWidgetId,
    keys: Object.keys(payload).join(","),
  });

  const resolvedMessageId = messageId ?? webhookId ?? `inbound-${Date.now()}`;
  const dedupeKey = messageId ? `msg:${messageId}` : `wh:${resolvedMessageId}`;
  if (!(await claimWebhookEvent(dedupeKey))) {
    log.info("webhook", "duplicate inbound event skipped", { dedupeKey });
    return Response.json({ duplicate: true });
  }

  const dateAdded = typeof payload.dateAdded === "string" ? payload.dateAdded : new Date().toISOString();
  const trimmedBody = body.trim();

  const resolvedConvId = await resolveConversationId(locationId, contactId, conversationId);
  if (!resolvedConvId) {
    log.error("webhook", "no conversationId; skipping turn", { contactId });
    return Response.json({ ignored: true, reason: "no_conversation_id" });
  }

  if (await isConversationHandedOver(resolvedConvId)) {
    log.info("webhook", "conversation handed over; ignoring inbound", { conv: resolvedConvId });
    return Response.json({ ignored: true, reason: "handed_over" });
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
      log.info("webhook", "duplicate message row skipped", { msg: resolvedMessageId });
      return Response.json({ duplicate: true });
    }
  } catch (err) {
    log.error("webhook", "ingest failed", { err });
    await releaseWebhookEvent(dedupeKey);
    return Response.json({ error: "ingest_failed" }, { status: 500 });
  }

  log.info("webhook", "inbound message", {
    channel: replyType,
    contactId,
    conv: resolvedConvId,
    msg: resolvedMessageId,
    body: trimmedBody,
  });

  inbound.update({
    input: trimmedBody,
    metadata: {
      channel: replyType,
      contact_id: contactId,
      location_id: locationId,
      conversation_id: resolvedConvId,
      message_id: resolvedMessageId,
    },
  });
  inbound.markScheduled();

  after(async () => {
    try {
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
          inbound,
        });
      } catch (err) {
        log.error("webhook", "unexpected turn error after response", { err });
      } finally {
        turn.release();
      }
    } finally {
      // No-op if the turn already ended the root; covers failures before the turn started.
      inbound.end();
    }
  });

  return Response.json({ success: true });
}
