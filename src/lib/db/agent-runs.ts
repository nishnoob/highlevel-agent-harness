import { desc, eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { log } from "@/lib/logger";
import { agentRuns, type AgentRunStatus } from "@/lib/db/schema";

export type AgentRunRecord = {
  id: string;
  conversationId: string;
  locationId: string;
  contactId: string;
  triggerMessageId: string;
  replyMessageId: string | null;
  status: AgentRunStatus;
  windowSize: number | null;
  windowVersion: number | null;
  provider: string | null;
  model: string | null;
  errorCode: string | null;
  langfuseTraceId: string | null;
  createdAt: string;
  finishedAt: string | null;
};

export async function insertPendingRun(input: {
  conversationId: string;
  locationId: string;
  contactId: string;
  triggerMessageId: string;
  provider: string;
  model: string;
}): Promise<string> {
  const [row] = await getDb()
    .insert(agentRuns)
    .values({
      conversationId: input.conversationId,
      locationId: input.locationId,
      contactId: input.contactId,
      triggerMessageId: input.triggerMessageId,
      status: "pending",
      provider: input.provider,
      model: input.model,
    })
    .returning({ id: agentRuns.id });
  return row!.id;
}

export async function setRunAssembly(
  runId: string,
  input: { windowSize: number; windowVersion: number },
): Promise<void> {
  await getDb()
    .update(agentRuns)
    .set({
      windowSize: input.windowSize,
      windowVersion: input.windowVersion,
    })
    .where(eq(agentRuns.id, runId));
}

export async function setLangfuseTraceId(runId: string, traceId: string | null): Promise<void> {
  if (!traceId) return;
  try {
    await getDb()
      .update(agentRuns)
      .set({ langfuseTraceId: traceId })
      .where(eq(agentRuns.id, runId));
  } catch (err) {
    log.error("agent-runs", "set langfuse trace id failed", { err });
  }
}

export async function setRunReplyMessageId(runId: string, replyMessageId: string): Promise<void> {
  await getDb()
    .update(agentRuns)
    .set({ replyMessageId })
    .where(eq(agentRuns.id, runId));
}

export async function finalizeRun(input: {
  id: string;
  status: AgentRunStatus;
  errorCode?: string | null;
}): Promise<void> {
  await getDb()
    .update(agentRuns)
    .set({
      status: input.status,
      errorCode: input.errorCode ?? null,
      finishedAt: new Date(),
    })
    .where(eq(agentRuns.id, input.id));
}

function rowToRecord(row: typeof agentRuns.$inferSelect): AgentRunRecord {
  return {
    id: row.id,
    conversationId: row.conversationId,
    locationId: row.locationId,
    contactId: row.contactId,
    triggerMessageId: row.triggerMessageId,
    replyMessageId: row.replyMessageId,
    status: row.status as AgentRunStatus,
    windowSize: row.windowSize,
    windowVersion: row.windowVersion,
    provider: row.provider,
    model: row.model,
    errorCode: row.errorCode,
    langfuseTraceId: row.langfuseTraceId,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

export async function listRuns(conversationId: string): Promise<AgentRunRecord[]> {
  const rows = await getDb()
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.conversationId, conversationId))
    .orderBy(desc(agentRuns.createdAt));
  return rows.map(rowToRecord);
}