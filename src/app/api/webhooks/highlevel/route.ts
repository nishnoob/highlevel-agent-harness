import { publish } from "@/lib/chat-hub";
import { sendConversationMessage, type ConversationMessageType } from "@/lib/highlevel";
import { verifyWebhookSignature } from "@/lib/verify";

const STATIC_REPLY = "Thanks for your message! I received it and will get back to you shortly.";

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
  console.log("[webhook] payload:", JSON.stringify(payload, null, 2));

  const { type, direction, contactId, conversationId, locationId, body, messageType, messageId } = payload as Record<
    string,
    string | undefined
  >;

  if (type !== "InboundMessage" || direction !== "inbound") {
    console.log(`[webhook] ignored (type=${type}, direction=${direction})`);
    return Response.json({ ignored: true });
  }

  const replyType = replyTypeFor(payload);
  if (!replyType) {
    console.log(`[webhook] ignored (unsupported messageType=${messageType ?? "n/a"})`);
    return Response.json({ ignored: true });
  }
  if (!contactId || !locationId) {
    console.error("[webhook] inbound payload missing contactId or locationId");
    return Response.json({ ignored: true });
  }

  console.log(
    `[webhook] echo fields messageType=${messageType ?? "n/a"} chatWidgetId=${String(payload.chatWidgetId ?? "n/a")} messageId=${messageId ?? "n/a"}`,
  );
  console.log(
    `[webhook] inbound ${replyType} from contact ${contactId} in conversation ${conversationId ?? "n/a"} @ location ${locationId} (messageId=${messageId ?? "n/a"}): ${body ?? ""}`,
  );

  if (messageId && body) {
    publish(contactId, {
      role: "user",
      messageId,
      body,
      dateAdded: typeof payload.dateAdded === "string" ? payload.dateAdded : new Date().toISOString(),
    });
  }

  try {
    const result = await sendConversationMessage(locationId, contactId, replyType, STATIC_REPLY);
    console.log("[reply] result:", JSON.stringify(result));

    if ("skipped" in result) return Response.json({ success: true });

    const replyBody = result.body as Record<string, unknown> | string | undefined;
    const replyMessageId =
      replyBody && typeof replyBody === "object" && "messageId" in replyBody
        ? String(replyBody.messageId)
        : `agent-${messageId ?? Date.now()}`;

    publish(contactId, {
      role: "agent",
      messageId: replyMessageId,
      body: STATIC_REPLY,
      dateAdded: new Date().toISOString(),
    });
  } catch (e) {
    console.error("[reply] request failed:", e);
  }

  // Always 2xx once the event was accepted, otherwise HighLevel retries up to 12 times.
  return Response.json({ success: true });
}
