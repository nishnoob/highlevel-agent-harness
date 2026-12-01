import { randomUUID } from "node:crypto";

import { HighLevelHttpError, highLevelJson, resolveToken, snippet } from "./http";

/**
 * Source: HighLevel Conversations API, "Add an inbound message":
 *   https://marketplace.gohighlevel.com/docs/ghl/conversations/add-an-inbound-message
 *   OpenAPI: https://github.com/GoHighLevel/highlevel-api-docs/blob/main/apps/conversations.json  (ProcessMessageBodyDto)
 *
 *   POST https://services.leadconnectorhq.com/conversations/messages/inbound
 *   Headers: Authorization: Bearer <sub-account token with scope conversations/message.write>, Version: 2021-04-15
 *   Body (required: type, conversationId, contactId, conversationProviderId):
 *     { type: "Live_Chat", conversationId, contactId, message, direction: "inbound", conversationProviderId }
 *   `direction` DEFAULTS TO "outbound" per the docs, so it is always sent explicitly.
 *   Response 200: { success, conversationId, messageId, message, contactId, dateAdded? }
 *
 * `conversationProviderId` is documented as required but belongs to a Conversation Provider registered in the
 * Marketplace app. It is read from `EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID` and sent when set.
 */
const INBOUND_PATH = "/conversations/messages/inbound";
const CONVERSATIONS_API_VERSION = "2021-04-15";
export const PROVIDER_ID_ENV = "EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID";

export type InboundResult = { messageId: string; dateAdded?: string };

function hintFor(status: number, bodyText: string): string | null {
  if (status === 401 || status === 403) {
    return "token likely lacks scope conversations/message.write: add it to the Marketplace app and reinstall it on the location";
  }
  if (/provider/i.test(bodyText) || (status === 400 && !process.env[PROVIDER_ID_ENV])) {
    return `conversationProviderId is required by this endpoint: set ${PROVIDER_ID_ENV} to a Conversation Provider id of your Marketplace app`;
  }
  return null;
}

/**
 * Inbound modes:
 *  - "highlevel" (default): HighLevel's "Add an inbound message" API; HighLevel delivers the real signed webhook.
 *  - "direct" (EVAL_INBOUND_MODE=direct): POST the same InboundMessage payload straight to YOUR server
 *    (EVAL_SERVER_URL, default http://localhost:3000). Fallback for when the HighLevel inbound API is not usable
 *    (it needs a Conversation Provider). The server must run with SKIP_WEBHOOK_VERIFY=true because the eval cannot
 *    sign payloads. Latency is measured server-side from webhook_events, so it is unaffected by the mode.
 *    The reply is still sent for real through HighLevel to the eval contact.
 */
export type InboundMode = "highlevel" | "direct";

export function inboundMode(): InboundMode {
  return process.env.EVAL_INBOUND_MODE?.trim() === "direct" ? "direct" : "highlevel";
}

const WEBHOOK_PATH = "/api/webhooks/highlevel";

async function addInboundDirect(input: {
  locationId: string;
  conversationId: string;
  contactId: string;
  message: string;
}): Promise<InboundResult> {
  const step = "direct.webhook";
  const base = (process.env.EVAL_SERVER_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
  const messageId = `eval-${randomUUID()}`;
  const dateAdded = new Date().toISOString();

  let res: Response;
  try {
    res = await fetch(`${base}${WEBHOOK_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "InboundMessage",
        direction: "inbound",
        locationId: input.locationId,
        contactId: input.contactId,
        conversationId: input.conversationId,
        body: input.message,
        messageType: "TYPE_LIVE_CHAT",
        messageId,
        dateAdded,
      }),
    });
  } catch (err) {
    throw new HighLevelHttpError({
      step,
      status: 0,
      bodySnippet: snippet(err instanceof Error ? err.message : String(err)),
      hint: `could not reach ${base}: is your server running? set EVAL_SERVER_URL if it is not on port 3000`,
    });
  }
  const text = await res.text();
  if (!res.ok) {
    throw new HighLevelHttpError({
      step,
      status: res.status,
      bodySnippet: snippet(text),
      hint:
        res.status === 401
          ? "server rejected the unsigned payload: start it with SKIP_WEBHOOK_VERIFY=true for direct mode"
          : null,
    });
  }
  return { messageId, dateAdded };
}

export async function addInboundMessage(input: {
  locationId: string;
  conversationId: string;
  contactId: string;
  message: string;
}): Promise<InboundResult> {
  if (inboundMode() === "direct") return addInboundDirect(input);

  const step = "conversations.messages.inbound";
  const token = await resolveToken(input.locationId, step);
  const providerId = process.env[PROVIDER_ID_ENV]?.trim();

  const { json } = await highLevelJson({
    step,
    method: "POST",
    path: INBOUND_PATH,
    version: CONVERSATIONS_API_VERSION,
    token,
    body: {
      type: "Live_Chat",
      conversationId: input.conversationId,
      contactId: input.contactId,
      message: input.message,
      direction: "inbound",
      ...(providerId ? { conversationProviderId: providerId } : {}),
    },
    hint: hintFor,
  });

  const messageId = typeof json.messageId === "string" ? json.messageId : null;
  if (!messageId) {
    throw new HighLevelHttpError({
      step,
      status: 200,
      bodySnippet: `response has no messageId: ${snippet(JSON.stringify(json))}`,
    });
  }
  return {
    messageId,
    ...(typeof json.dateAdded === "string" ? { dateAdded: json.dateAdded } : {}),
  };
}

export const WARMUP_MESSAGE = "Hello, are you there?";

/** Sends a harmless inbound message used by preflight to prove the webhook round trip works. */
export function sendWarmup(ctx: { locationId: string; conversationId: string; contactId: string }): Promise<InboundResult> {
  return addInboundMessage({ ...ctx, message: WARMUP_MESSAGE });
}
