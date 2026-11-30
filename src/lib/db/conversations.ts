import { desc, eq, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { agentRuns, conversations, messages } from "@/lib/db/schema";
import type { AgentRunStatus, HandoverReason } from "@/lib/db/schema";

export type ConversationListItem = {
  id: string;
  locationId: string;
  contactId: string;
  contactName: string | null;
  contactEmail: string | null;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  latestRunStatus: AgentRunStatus | null;
  latestRunCreatedAt: string | null;
  handedOverAt: string | null;
  handoverReason: HandoverReason | null;
  handoverSummary: string | null;
};

export async function upsertConversation(input: {
  id: string;
  locationId: string;
  contactId: string;
  lastMessageAt: Date;
}) {
  const db = getDb();
  await db
    .insert(conversations)
    .values({
      id: input.id,
      locationId: input.locationId,
      contactId: input.contactId,
      lastMessageAt: input.lastMessageAt,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: conversations.id,
      set: {
        lastMessageAt: sql`greatest(${conversations.lastMessageAt}, excluded.last_message_at)`,
        updatedAt: new Date(),
      },
    });
}

export async function setContactDetails(
  conversationId: string,
  details: { contactName: string | null; contactEmail: string | null; contactPhone: string | null },
) {
  await getDb()
    .update(conversations)
    .set({
      contactName: details.contactName,
      contactEmail: details.contactEmail,
      contactPhone: details.contactPhone,
      updatedAt: new Date(),
    })
    .where(eq(conversations.id, conversationId));
}

export async function markBackfilled(conversationId: string) {
  await getDb()
    .update(conversations)
    .set({ backfilledAt: new Date(), updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));
}

export async function getConversation(conversationId: string) {
  const [row] = await getDb().select().from(conversations).where(eq(conversations.id, conversationId)).limit(1);
  return row ?? null;
}

export async function isConversationHandedOver(conversationId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ handedOverAt: conversations.handedOverAt })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);
  return row?.handedOverAt != null;
}

export async function markConversationHandedOver(
  conversationId: string,
  input: {
    reason: HandoverReason;
    summary: string | null;
    ownerId: string | null;
    ownerName: string | null;
  },
): Promise<void> {
  await getDb()
    .update(conversations)
    .set({
      handedOverAt: new Date(),
      handoverReason: input.reason,
      handoverSummary: input.summary,
      handoverOwnerId: input.ownerId,
      handoverOwnerName: input.ownerName,
      updatedAt: new Date(),
    })
    .where(eq(conversations.id, conversationId));
}

export async function isSessionUrlSynced(conversationId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ sessionUrlSyncedAt: conversations.sessionUrlSyncedAt })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);
  return row?.sessionUrlSyncedAt != null;
}

export async function markSessionUrlSynced(conversationId: string): Promise<void> {
  await getDb()
    .update(conversations)
    .set({ sessionUrlSyncedAt: new Date(), updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));
}

export async function bumpLastMessageAt(conversationId: string, at: Date) {
  await getDb()
    .update(conversations)
    .set({
      lastMessageAt: sql`greatest(${conversations.lastMessageAt}, ${at})`,
      updatedAt: new Date(),
    })
    .where(eq(conversations.id, conversationId));
}

export async function listConversations(limit = 50): Promise<ConversationListItem[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(conversations)
    .orderBy(desc(conversations.lastMessageAt))
    .limit(limit);

  const items: ConversationListItem[] = [];
  for (const conv of rows) {
    const [lastMsg] = await db
      .select({ body: messages.body })
      .from(messages)
      .where(eq(messages.conversationId, conv.id))
      .orderBy(desc(messages.dateAdded), desc(messages.id))
      .limit(1);

    const [lastRun] = await db
      .select({ status: agentRuns.status, createdAt: agentRuns.createdAt })
      .from(agentRuns)
      .where(eq(agentRuns.conversationId, conv.id))
      .orderBy(desc(agentRuns.createdAt))
      .limit(1);

    items.push({
      id: conv.id,
      locationId: conv.locationId,
      contactId: conv.contactId,
      contactName: conv.contactName,
      contactEmail: conv.contactEmail,
      lastMessageAt: conv.lastMessageAt.toISOString(),
      lastMessagePreview: lastMsg?.body?.slice(0, 120) ?? null,
      latestRunStatus: (lastRun?.status as AgentRunStatus | undefined) ?? null,
      latestRunCreatedAt: lastRun?.createdAt?.toISOString() ?? null,
      handedOverAt: conv.handedOverAt?.toISOString() ?? null,
      handoverReason: (conv.handoverReason as HandoverReason | null) ?? null,
      handoverSummary: conv.handoverSummary ?? null,
    });
  }
  return items;
}

export async function getConversationWithContext(conversationId: string) {
  const conv = await getConversation(conversationId);
  if (!conv) return null;
  return conv;
}