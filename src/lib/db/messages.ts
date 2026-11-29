import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { ModelMessage } from "ai";

import { getDb, type Db } from "@/lib/db/client";
import { messages, type MessageSender } from "@/lib/db/schema";

export type StoredMessage = {
  id: string;
  conversationId: string;
  sender: MessageSender;
  channel: string;
  body: string;
  parts: ModelMessage[] | null;
  dateAdded: Date;
};

export type MessageRowInput = {
  id: string;
  conversationId: string;
  sender: MessageSender;
  channel: string;
  body: string;
  dateAdded: Date;
  parts?: ModelMessage[] | null;
};

type DbExecutor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

function rowToStored(row: typeof messages.$inferSelect): StoredMessage {
  return {
    id: row.id,
    conversationId: row.conversationId,
    sender: row.sender as MessageSender,
    channel: row.channel,
    body: row.body,
    parts: (row.parts ?? null) as ModelMessage[] | null,
    dateAdded: row.dateAdded,
  };
}

function messageValues(row: MessageRowInput) {
  return {
    id: row.id,
    conversationId: row.conversationId,
    sender: row.sender,
    channel: row.channel,
    body: row.body,
    dateAdded: row.dateAdded,
    parts: row.parts ?? null,
  };
}

export async function insertMessageRow(executor: DbExecutor, row: MessageRowInput): Promise<void> {
  await executor.insert(messages).values(messageValues(row));
}

export async function insertMessages(rows: MessageRowInput[]): Promise<number> {
  if (rows.length === 0) return 0;
  const inserted = await getDb()
    .insert(messages)
    .values(rows.map(messageValues))
    .onConflictDoNothing()
    .returning({ id: messages.id });
  return inserted.length;
}

export async function insertMessage(row: MessageRowInput): Promise<boolean> {
  const n = await insertMessages([row]);
  return n > 0;
}

export async function getMessageById(id: string): Promise<StoredMessage | null> {
  const [row] = await getDb().select().from(messages).where(eq(messages.id, id)).limit(1);
  if (!row) return null;
  return rowToStored(row);
}

export async function getWindowUpTo(
  conversationId: string,
  cutoffDateAdded: Date,
  cutoffId: string,
  limit: number,
): Promise<StoredMessage[]> {
  const rows = await getDb()
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.conversationId, conversationId),
        sql`(${messages.dateAdded}, ${messages.id}) <= (${cutoffDateAdded}::timestamptz, ${cutoffId})`,
      ),
    )
    .orderBy(desc(messages.dateAdded), desc(messages.id))
    .limit(limit);

  return rows.reverse().map(rowToStored);
}

export async function listMessages(conversationId: string): Promise<StoredMessage[]> {
  const rows = await getDb()
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.dateAdded), asc(messages.id));

  return rows.map(rowToStored);
}