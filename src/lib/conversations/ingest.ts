import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import {
  bumpLastMessageAt,
  getConversation,
  markBackfilled,
  setContactDetails,
  upsertConversation,
} from "@/lib/db/conversations";
import {
  insertMessage,
  insertMessageRow,
  insertMessages,
  type MessageRowInput,
} from "@/lib/db/messages";
import type { ModelMessage } from "ai";
import { agentRuns, messages } from "@/lib/db/schema";
import { getContact } from "@/lib/crm/contacts";
import { log } from "@/lib/logger";
import {
  getConversationMessages,
  mapMessageTypeToChannel,
  type ConversationMessageType,
} from "@/lib/highlevel";

export async function recordInboundMessage(input: {
  conversationId: string;
  locationId: string;
  contactId: string;
  messageId: string;
  body: string;
  dateAdded: string;
  channel: ConversationMessageType;
}) {
  const date = new Date(input.dateAdded);
  await upsertConversation({
    id: input.conversationId,
    locationId: input.locationId,
    contactId: input.contactId,
    lastMessageAt: date,
  });

  const inserted = await insertMessage({
    id: input.messageId,
    conversationId: input.conversationId,
    sender: "customer",
    channel: input.channel,
    body: input.body,
    dateAdded: date,
  });

  if (!inserted) {
    return { duplicate: true as const };
  }
  return { duplicate: false as const };
}

export async function ensureContact(locationId: string, conversationId: string) {
  const conv = await getConversation(conversationId);
  if (!conv || conv.contactName) return;

  const result = await getContact(locationId, conv.contactId);
  if ("error" in result) {
    log.warn("ingest", "getContact failed", { conv: conversationId, error: result.error });
    return;
  }
  await setContactDetails(conversationId, result.contact);
}

export async function ensureBackfilled(locationId: string, conversationId: string) {
  const conv = await getConversation(conversationId);
  if (!conv || conv.backfilledAt) return;

  const result = await getConversationMessages(locationId, conversationId, 50);
  if ("error" in result) {
    log.warn("ingest", "backfill failed", { conv: conversationId, error: result.error });
    return;
  }

  const rows: MessageRowInput[] = result.messages.map((m) => ({
    id: m.id,
    conversationId,
    sender: m.sender,
    channel: m.channel,
    body: m.body,
    dateAdded: new Date(m.dateAdded),
  }));
  await insertMessages(rows);
  await markBackfilled(conversationId);
}

function clampReplyDate(triggerDate: Date, replyDate: Date): Date {
  const min = new Date(triggerDate.getTime() + 1);
  return replyDate.getTime() < min.getTime() ? min : replyDate;
}

export async function recordAgentReply(input: {
  runId: string;
  conversationId: string;
  triggerMessageId: string;
  replyBody: string;
  channel: ConversationMessageType;
  messageId: string | null;
  dateAdded: string | null;
  parts?: ModelMessage[] | null;
}): Promise<{ replyMessageId: string; replyIdMissing: boolean }> {
  const db = getDb();
  const triggerRow = await db.select().from(messages).where(eq(messages.id, input.triggerMessageId)).limit(1);
  const triggerDate = triggerRow[0]?.dateAdded ?? new Date();

  let replyId = input.messageId;
  let replyIdMissing = false;
  if (!replyId) {
    replyId = `local-${input.runId}`;
    replyIdMissing = true;
    log.warn("ingest", "send response missing messageId", { replyId });
  }

  const replyDate = clampReplyDate(
    triggerDate,
    input.dateAdded ? new Date(input.dateAdded) : new Date(),
  );

  await db.transaction(async (tx) => {
    await insertMessageRow(tx, {
      id: replyId,
      conversationId: input.conversationId,
      sender: "agent",
      channel: input.channel,
      body: input.replyBody,
      dateAdded: replyDate,
      parts: input.parts ?? null,
    });
    await tx.update(agentRuns).set({ replyMessageId: replyId }).where(eq(agentRuns.id, input.runId));
  });

  await bumpLastMessageAt(input.conversationId, replyDate);

  return { replyMessageId: replyId, replyIdMissing };
}

export function channelFromReplyType(type: ConversationMessageType): string {
  return mapMessageTypeToChannel(type);
}