import type { ModelMessage } from "ai";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { agentRuns, messages, webhookEvents } from "@/lib/db/schema";

import type {
  CapturedTurn,
  RetrievalInvocation,
  RetrievedChunk,
  ToolInvocation,
  TurnStatus,
} from "../../core/types";

export const VECTOR_INDEX_NAME = "kb_chunks_embedding_hnsw_idx";
export const KB_TOOL_NAME = "search_knowledge_base";
/** pg_stat counters flush lazily; wait this long after the run before reading the index-scan counter. */
export const STATS_SETTLE_MS = 1500;
export const POLL_INTERVAL_MS = 500;
export const DEFAULT_RUN_TIMEOUT_MS = 120_000;

export type RunRow = typeof agentRuns.$inferSelect;
export type ReplyRow = { id: string; body: string; parts: ModelMessage[] | null; createdAt: Date };

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** `idx_scan` of the HNSW index, or null if the index is missing from pg_stat_user_indexes. */
export async function snapshotVectorIndexScans(): Promise<number | null> {
  const res = await getDb().execute(
    sql`SELECT idx_scan FROM pg_stat_user_indexes WHERE indexrelname = ${VECTOR_INDEX_NAME} LIMIT 1`,
  );
  const row = res.rows[0] as { idx_scan?: string | number } | undefined;
  return row?.idx_scan === undefined ? null : Number(row.idx_scan);
}

/** Polls `webhook_events` for `msg:<messageId>`; returns its created_at, or null on timeout. */
export async function waitForWebhook(messageId: string, timeoutMs: number): Promise<Date | null> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    const [row] = await getDb()
      .select({ createdAt: webhookEvents.createdAt })
      .from(webhookEvents)
      .where(eq(webhookEvents.dedupeKey, `msg:${messageId}`))
      .limit(1);
    if (row) return row.createdAt;
    if (Date.now() >= deadline) return null;
    await sleep(POLL_INTERVAL_MS);
  }
}

async function findRunByTrigger(messageId: string): Promise<RunRow | null> {
  const [row] = await getDb()
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.triggerMessageId, messageId))
    .orderBy(desc(agentRuns.createdAt))
    .limit(1);
  return row ?? null;
}

export async function readRun(runId: string): Promise<RunRow | null> {
  const [row] = await getDb().select().from(agentRuns).where(eq(agentRuns.id, runId)).limit(1);
  return row ?? null;
}

/**
 * Polls `agent_runs` for the trigger message until status != 'pending'. On timeout returns the last seen row (still
 * 'pending') or null if no run was ever created (e.g. the webhook was ignored or ingest failed).
 */
export async function waitForRun(messageId: string, timeoutMs = DEFAULT_RUN_TIMEOUT_MS): Promise<RunRow | null> {
  const deadline = Date.now() + timeoutMs;
  let last: RunRow | null = null;
  while (true) {
    last = await findRunByTrigger(messageId);
    if (last && last.status !== "pending") return last;
    if (Date.now() >= deadline) return last;
    await sleep(POLL_INTERVAL_MS);
  }
}

function toReply(row: typeof messages.$inferSelect): ReplyRow {
  return { id: row.id, body: row.body, parts: row.parts ?? null, createdAt: row.createdAt };
}

/** The agent reply row: by `reply_message_id`, else the newest agent message after the trigger. */
export async function readReply(run: RunRow): Promise<ReplyRow | null> {
  const db = getDb();
  if (run.replyMessageId) {
    const [row] = await db.select().from(messages).where(eq(messages.id, run.replyMessageId)).limit(1);
    if (row) return toReply(row);
  }
  const [trigger] = await db
    .select({ dateAdded: messages.dateAdded })
    .from(messages)
    .where(eq(messages.id, run.triggerMessageId))
    .limit(1);
  if (!trigger) return null;
  const [row] = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.conversationId, run.conversationId),
        eq(messages.sender, "agent"),
        gt(messages.dateAdded, trigger.dateAdded),
      ),
    )
    .orderBy(desc(messages.dateAdded), asc(messages.id))
    .limit(1);
  return row ? toReply(row) : null;
}

/** Same `{ type: "json", value }` unwrapping as `src/lib/skills/tool-output.ts`, plus the error/text variants. */
function unwrapOutput(output: unknown): { value: unknown; isError: boolean } {
  if (typeof output === "object" && output !== null && "type" in output && "value" in output) {
    const { type, value } = output as { type: unknown; value: unknown };
    if (type === "json" || type === "text") return { value, isError: false };
    if (type === "error-json" || type === "error-text") return { value, isError: true };
  }
  return { value: output, isError: false };
}

/** Pairs `tool-call` parts (assistant) with `tool-result` parts (tool) by toolCallId, in call order. */
export function extractToolCalls(parts: ModelMessage[] | null): ToolInvocation[] {
  if (!parts?.length) return [];

  const outputsById = new Map<string, unknown>();
  for (const message of parts) {
    if (message.role !== "tool" || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type !== "tool-result") continue;
      const { value, isError } = unwrapOutput("output" in part ? part.output : undefined);
      outputsById.set(part.toolCallId, isError ? { status: "error", message: value } : value);
    }
  }

  const calls: ToolInvocation[] = [];
  for (const message of parts) {
    if (message.role !== "assistant" || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type !== "tool-call") continue;
      calls.push({
        toolName: part.toolName,
        input: part.input,
        ...(outputsById.has(part.toolCallId) ? { output: outputsById.get(part.toolCallId) } : {}),
      });
    }
  }
  return calls;
}

type RawChunk = { source?: unknown; title?: unknown; section?: unknown; content?: unknown; score?: unknown };

function toChunk(raw: unknown, withContent: boolean): RetrievedChunk {
  const c = (typeof raw === "object" && raw !== null ? raw : {}) as RawChunk;
  return {
    docId: typeof c.source === "string" ? c.source : "",
    title: typeof c.title === "string" ? c.title : "",
    section: typeof c.section === "string" ? c.section : "",
    content: withContent && typeof c.content === "string" ? c.content : "",
    score: typeof c.score === "number" ? c.score : 0,
  };
}

function inputQuery(input: unknown): string {
  const q = typeof input === "object" && input !== null ? (input as { query?: unknown }).query : undefined;
  return typeof q === "string" ? q : "";
}

/** Parses one `search_knowledge_base` call per `KnowledgeBaseSearchResult` (src/lib/kb/search.ts). */
function toInvocation(call: ToolInvocation): RetrievalInvocation {
  const out = (typeof call.output === "object" && call.output !== null ? call.output : null) as Record<
    string,
    unknown
  > | null;
  const query = typeof out?.query === "string" ? out.query : inputQuery(call.input);
  const threshold = typeof out?.threshold === "number" ? out.threshold : null;

  if (out?.status === "ok" && Array.isArray(out.results)) {
    return { query, status: "ok", threshold, chunks: out.results.map((r) => toChunk(r, true)), candidates: [] };
  }
  if (out?.status === "no_relevant_results" && Array.isArray(out.candidates)) {
    return {
      query,
      status: "no_relevant_results",
      threshold,
      chunks: [],
      candidates: out.candidates.map((r) => toChunk(r, false)),
    };
  }
  const message =
    typeof out?.message === "string"
      ? out.message
      : call.output === undefined
        ? "no tool result recorded for this call"
        : "unrecognised search_knowledge_base output";
  return { query, status: "error", threshold, chunks: [], candidates: [], errorMessage: message };
}

export function extractRetrieval(toolCalls: ToolInvocation[]): CapturedTurn["retrieval"] {
  const kbCalls = toolCalls.filter((c) => c.toolName === KB_TOOL_NAME);
  return { invoked: kbCalls.length > 0, invocations: kbCalls.map(toInvocation) };
}

export function computeLatency(input: {
  webhookAt: Date | null;
  reply: ReplyRow | null;
  run: RunRow | null;
}): CapturedTurn["latency"] {
  const { webhookAt, reply, run } = input;
  return {
    webhookToSendMs: webhookAt && reply ? reply.createdAt.getTime() - webhookAt.getTime() : null,
    turnMs: run?.finishedAt ? run.finishedAt.getTime() - run.createdAt.getTime() : null,
    langfuseRootMs: null,
  };
}

/** LLM/provider failures (src/lib/llm/errors.ts): say nothing about agent quality. */
const LLM_INFRA_CODES = new Set([
  "missing_api_key",
  "auth_error",
  "rate_limit",
  "quota_exceeded",
  "model_not_found",
  "provider_error",
  "timeout",
]);
const CRM_INFRA_CODES = new Set(["crm_skipped", "crm_rejected"]);

export type RunClassification = {
  status: TurnStatus;
  errorCode: string | null;
  infraError: boolean;
  infraErrorDetail: string | null;
};

export function classifyRun(run: RunRow | null): RunClassification {
  if (!run) {
    return {
      status: "timeout",
      errorCode: null,
      infraError: true,
      infraErrorDetail: "webhook was received but no agent run was created (ignored, deduped or ingest failed)",
    };
  }
  const code = run.errorCode;
  const base = { errorCode: code };

  if (run.status === "pending") {
    return { ...base, status: "timeout", infraError: true, infraErrorDetail: "agent run still pending when the wait timed out" };
  }
  if (run.status === "completed") {
    if (code && LLM_INFRA_CODES.has(code)) {
      return {
        ...base,
        status: "completed",
        infraError: true,
        infraErrorDetail: `LLM failed (${code}); a handover fallback message was sent instead of a model answer`,
      };
    }
    return { ...base, status: "completed", infraError: false, infraErrorDetail: null };
  }
  if (run.status === "aborted") {
    if (code === "handed_over") {
      return { ...base, status: "aborted", infraError: false, infraErrorDetail: null };
    }
    return {
      ...base,
      status: "aborted",
      infraError: true,
      infraErrorDetail: `run aborted${code ? ` (${code})` : ""}: superseded by another inbound message for the same contact`,
    };
  }
  if (code && CRM_INFRA_CODES.has(code)) {
    return {
      ...base,
      status: "crm_rejected",
      infraError: true,
      infraErrorDetail: `HighLevel did not accept the agent reply (${code}); generated text was not stored`,
    };
  }
  if (code && LLM_INFRA_CODES.has(code)) {
    return {
      ...base,
      status: code === "timeout" ? "timeout" : "failed",
      infraError: true,
      infraErrorDetail: `LLM provider failure (${code})`,
    };
  }
  return { ...base, status: "failed", infraError: false, infraErrorDetail: null };
}
