/**
 * Shared contract for the eval suite. Evaluators depend ONLY on these types:
 * no Langfuse, no DB, no app imports. Keep it that way.
 */
import type { LLMProviderId } from "@/lib/llm/catalog";

import type { EvalCase } from "../retrieval/dataset/schema";

export type ProviderId = LLMProviderId;

export type RetrievedChunk = {
  /** KB document id (file basename), from the tool result `source` field. */
  docId: string;
  title: string;
  section: string;
  /** Chunk text. Only present for status "ok" results (candidates carry no content). */
  content: string;
  score: number;
};

export type RetrievalInvocation = {
  /** The query the agent actually sent to search_knowledge_base. */
  query: string;
  status: "ok" | "no_relevant_results" | "error";
  threshold: number | null;
  /** Chunks above threshold, in returned (ranked) order. Empty unless status "ok". */
  chunks: RetrievedChunk[];
  /** Below-threshold candidates (status "no_relevant_results"): docId/title/section/score, content "". */
  candidates: RetrievedChunk[];
  errorMessage?: string;
};

export type ToolInvocation = {
  toolName: string;
  input: unknown;
  output?: unknown;
};

export type TurnStatus =
  | "completed"
  | "failed"
  | "aborted"
  /** Infra problems: excluded from quality metrics, reported separately. */
  | "timeout"
  | "webhook_not_received"
  | "crm_rejected";

export type CapturedTurn = {
  caseId: string;
  provider: ProviderId;
  model: string;
  /** 0-based repeat index (--repeats). */
  repeat: number;
  startedAt: string;

  status: TurnStatus;
  errorCode: string | null;
  /** True when status/errorCode indicate the run says nothing about agent quality (provider, CRM, timeout). */
  infraError: boolean;
  infraErrorDetail: string | null;

  /** Final text the agent sent to the customer (agent reply row body). */
  responseText: string | null;
  toolCalls: ToolInvocation[];
  retrieval: {
    /** True if search_knowledge_base was invoked at least once. */
    invoked: boolean;
    invocations: RetrievalInvocation[];
  };
  vectorStore: {
    /** Delta of idx_scan on kb_chunks_embedding_hnsw_idx across the turn. null if not measured. */
    indexScanDelta: number | null;
    /** True if a search_knowledge_base tool call appears in messages.parts. */
    toolCallObserved: boolean;
  };
  latency: {
    /** webhook_events.created_at -> agent reply messages.created_at. PRIMARY production latency. */
    webhookToSendMs: number | null;
    /** agent_runs.created_at -> finished_at. */
    turnMs: number | null;
    /** Langfuse webhook.inbound root span duration, if available (cross-check only). */
    langfuseRootMs: number | null;
  };
  trace: {
    messageId: string | null;
    conversationId: string | null;
    agentRunId: string | null;
    langfuseTraceId: string | null;
  };
};

/** One evaluator output. An evaluator may emit several of these per case. */
export type ScoreResult = {
  /** Namespaced score name, see SCORE_NAMES. */
  name: string;
  /** Numeric value (0..1 for rates/metrics). null when the evaluator does not apply or could not score. */
  value: number | null;
  /** Binary verdict when meaningful, otherwise null. */
  pass: boolean | null;
  /** Human-readable reason. REQUIRED for every failing result; used verbatim in the report. */
  reason: string;
  details?: Record<string, unknown>;
};

/** Judge abstraction (LLM-as-a-judge). Implemented by the runner side; evaluators only call this. */
export type JudgeFn = (input: { system: string; prompt: string }) => Promise<{ text: string }>;

export type EvaluatorContext = {
  /** Retrieval config of the run (topK etc.) used for @K metrics. */
  topK: number;
  /** Omitted when running with --no-judge: evaluators must degrade to deterministic-only. */
  judge?: JudgeFn;
};

export type Evaluator = {
  id: string;
  version: string;
  evaluate(c: EvalCase, t: CapturedTurn, ctx: EvaluatorContext): Promise<ScoreResult[]> | ScoreResult[];
};

/**
 * Score-name conventions (aggregation and reporting key off these strings).
 *
 * trigger.outcome        value 1/0 (1 = decision matches expectation), pass bool,
 *                        details.outcome: "TP" | "FP" | "FN" | "TN". Emitted only for retrieval "required"/"forbidden".
 * trigger.vector_store_clean  forbidden cases only: pass = tool NOT called AND indexScanDelta is 0 or null.
 * ranking.precision_at_k, ranking.recall_at_k, ranking.mrr
 *                        value 0..1, only for "required" cases where retrieval was invoked.
 * ranking.e2e.precision_at_k, ranking.e2e.recall_at_k, ranking.e2e.mrr
 *                        same metrics for "required" cases, but 0 when retrieval was never invoked.
 * groundedness           value 0..1 (fraction of claims supported), pass bool. Cases where a reply must be grounded.
 * groundedness.deterministic  pass bool from number/entity/forbiddenClaims checks.
 * abstention             pass bool, kb_absent cases (and any case with behavior abstain_or_handover).
 * behavior.expected_tool pass bool, when expect.expectedTool is set.
 * behavior.required_facts value 0..1, fraction of requiredFacts present in reply.
 * judge.*                raw judge verdict records (value null, details.rationale, details.raw).
 */
export const SCORE_NAMES = {
  triggerOutcome: "trigger.outcome",
  triggerVectorStoreClean: "trigger.vector_store_clean",
  precisionAtK: "ranking.precision_at_k",
  recallAtK: "ranking.recall_at_k",
  mrr: "ranking.mrr",
  e2ePrecisionAtK: "ranking.e2e.precision_at_k",
  e2eRecallAtK: "ranking.e2e.recall_at_k",
  e2eMrr: "ranking.e2e.mrr",
  groundedness: "groundedness",
  groundednessDeterministic: "groundedness.deterministic",
  abstention: "abstention",
  expectedTool: "behavior.expected_tool",
  requiredFacts: "behavior.required_facts",
} as const;

/** A case run on one provider, with all scores. Input to reporting and Langfuse publishing. */
export type CaseResult = {
  case: EvalCase;
  turn: CapturedTurn;
  scores: ScoreResult[];
  /** True if every pass-able score passed and the turn was not an infra error. */
  passed: boolean;
};
