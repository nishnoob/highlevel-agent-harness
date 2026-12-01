import { and, asc, count, desc, eq, gt } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { agentRuns, conversations, messages } from "@/lib/db/schema";

import type { ToolInvocation } from "../../core/types";
import type { HandoverCall, HandoverDbState } from "../types";

export {
  classifyRun,
  computeLatency,
  extractToolCalls,
  POLL_INTERVAL_MS,
  readReply,
  readRun,
  sleep,
  STATS_SETTLE_MS,
  waitForRun,
  waitForWebhook,
  DEFAULT_RUN_TIMEOUT_MS,
  type ReplyRow,
  type RunClassification,
  type RunRow,
} from "../../retrieval/runner/capture";

export const HANDOVER_TOOL_NAME = "handover_to_human";

function readStringField(obj: Record<string, unknown>, key: string): string | null {
  const v = obj[key];
  return typeof v === "string" ? v : null;
}

function readBoolField(obj: Record<string, unknown>, key: string): boolean | null {
  const v = obj[key];
  return typeof v === "boolean" ? v : null;
}

/** Parses the `handover_to_human` tool call from the turn's tool invocations. */
export function extractHandoverCall(toolCalls: ToolInvocation[]): HandoverCall | null {
  const call = toolCalls.find((c) => c.toolName === HANDOVER_TOOL_NAME);
  if (!call) return null;

  const input =
    typeof call.input === "object" && call.input !== null ? (call.input as Record<string, unknown>) : {};
  const out =
    typeof call.output === "object" && call.output !== null ? (call.output as Record<string, unknown>) : null;

  return {
    reason: readStringField(input, "reason"),
    summary: readStringField(input, "summary"),
    tagAdded: out ? readBoolField(out, "tagAdded") : null,
    ownerAssigned: out ? readBoolField(out, "ownerAssigned") : null,
  };
}

const emptyHandoverDb: HandoverDbState = {
  handedOverAt: null,
  reason: null,
  summary: null,
  ownerId: null,
  ownerName: null,
};

export async function readHandoverDbState(conversationId: string): Promise<HandoverDbState> {
  const [row] = await getDb()
    .select({
      handedOverAt: conversations.handedOverAt,
      handoverReason: conversations.handoverReason,
      handoverSummary: conversations.handoverSummary,
      handoverOwnerId: conversations.handoverOwnerId,
      handoverOwnerName: conversations.handoverOwnerName,
    })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!row) return emptyHandoverDb;

  return {
    handedOverAt: row.handedOverAt ? row.handedOverAt.toISOString() : null,
    reason: row.handoverReason ?? null,
    summary: row.handoverSummary ?? null,
    ownerId: row.handoverOwnerId ?? null,
    ownerName: row.handoverOwnerName ?? null,
  };
}

export async function countAgentMessagesSince(conversationId: string, since: Date): Promise<number> {
  const [row] = await getDb()
    .select({ n: count() })
    .from(messages)
    .where(
      and(eq(messages.conversationId, conversationId), eq(messages.sender, "agent"), gt(messages.dateAdded, since)),
    );
  return Number(row?.n ?? 0);
}

export async function runExistsForMessage(messageId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(eq(agentRuns.triggerMessageId, messageId))
    .orderBy(desc(agentRuns.createdAt), asc(agentRuns.id))
    .limit(1);
  return Boolean(row);
}