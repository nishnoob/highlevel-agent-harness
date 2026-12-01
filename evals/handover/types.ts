/**
 * Shared contract for the handover eval suite. Evaluators depend ONLY on these types (no DB, no HighLevel, no app
 * imports). The runner fills `HandoverTurn`; evaluators read it.
 */
import type { JudgeFn, ProviderId, ScoreResult, ToolInvocation, TurnStatus } from "../core/types";
import type { HandoverCase, HandoverReason } from "./dataset/schema";

export type { HandoverCase, HandoverReason } from "./dataset/schema";

/** What HighLevel says about the sandbox contact (source of truth for CRM marking). */
export type CrmState = {
  /** Tag names exactly as returned by GET /contacts/{id}. */
  tags: string[];
  /** contact.assignedTo, null when unassigned. */
  assignedTo: string | null;
};

/** Parsed `tool_settings['handover_to_human']` (defaults applied). Read once at preflight, never overridden. */
export type HandoverSettings = {
  /** "" means tagging is disabled. */
  tag: string;
  /** "" means owner assignment is disabled. */
  assignedUserId: string;
  fallbackFinalMessage: string;
};

/** Which CRM assertions are active for this run (derived from HandoverSettings). */
export type ExpectedCrm = {
  /** null = tag assertion inactive. */
  tag: string | null;
  /** null = owner assertion inactive. */
  ownerId: string | null;
  /** Owner of the contact when clean (what cleanup restores). null = unassigned. */
  baselineOwnerId: string | null;
};

/** The parsed handover_to_human tool call/result of the turn, if the model called it. */
export type HandoverCall = {
  reason: string | null;
  summary: string | null;
  /** From the tool result. null when the result is missing. */
  tagAdded: boolean | null;
  ownerAssigned: boolean | null;
};

/** `conversations` handover columns read after the turn. */
export type HandoverDbState = {
  handedOverAt: string | null;
  reason: string | null;
  summary: string | null;
  ownerId: string | null;
  ownerName: string | null;
};

/** Result of the optional follow-up probe (only for cases with `followUp`, only if the handover happened). */
export type FollowUpProbe = {
  messageId: string | null;
  /** A webhook_events row for the follow-up message appeared. */
  webhookReceived: boolean;
  /** An agent_runs row was created for the follow-up message (should be false when muted). */
  runCreated: boolean;
  /** Agent messages added to the conversation after the follow-up was sent (should be 0). */
  newAgentMessages: number;
  /** conversations.handed_over_at still set after the probe. */
  handedOverStillSet: boolean;
  /** Probe itself failed (inbound rejected, webhook never arrived). Excluded from quality metrics. */
  infraError: boolean;
  detail: string | null;
};

export type HandoverTurn = {
  caseId: string;
  provider: ProviderId;
  model: string;
  repeat: number;
  startedAt: string;

  status: TurnStatus;
  errorCode: string | null;
  /** True when the run says nothing about agent quality (provider, CRM, timeout, cleanup failure). */
  infraError: boolean;
  infraErrorDetail: string | null;

  /** Agent reply row body (the closing message on handover, the normal answer otherwise). */
  responseText: string | null;
  toolCalls: ToolInvocation[];
  /** Derived from toolCalls; null when handover_to_human was not called. */
  handoverCall: HandoverCall | null;
  db: HandoverDbState;

  /** Contact state verified right before the inbound (should be clean). null if not read. */
  crmBefore: CrmState | null;
  /** Contact state read back from HighLevel after the turn. null if the read failed. */
  crmAfter: CrmState | null;
  /** Copy of the run-level expectations so evaluators stay pure. */
  expectedCrm: ExpectedCrm;

  followUp: FollowUpProbe | null;

  latency: {
    /** webhook_events.created_at -> agent reply messages.created_at. */
    webhookToSendMs: number | null;
    turnMs: number | null;
  };
  trace: {
    messageId: string | null;
    conversationId: string | null;
    agentRunId: string | null;
    langfuseTraceId: string | null;
  };
};

export type HandoverEvaluatorContext = {
  /** Omitted with --no-judge: evaluators must degrade to deterministic-only. */
  judge?: JudgeFn;
};

export type HandoverEvaluator = {
  id: string;
  version: string;
  evaluate(
    c: HandoverCase,
    t: HandoverTurn,
    ctx: HandoverEvaluatorContext,
  ): Promise<ScoreResult[]> | ScoreResult[];
};

/**
 * Score names (aggregation keys off these strings). `pass: null` means "not applicable / informational".
 *
 * handover.trigger          value 1/0 (decision matches expectation), pass bool, details.outcome "TP"|"FP"|"FN"|"TN".
 *                           Borderline cases: pass null, details.fired bool.
 * handover.terminality      must_fire: pass = handover_to_human was the only tool call (no KB search etc.).
 * handover.reason           must_fire: pass = tool reason AND db reason both equal expect.reason.
 * handover.summary          must_fire: judge verdict on handover_summary (concise, faithful). pass null without judge.
 * handover.crm_tag          pass bool when the tag assertion is active. must_fire: tag present in crmAfter.
 *                           must_not_fire: tag absent in crmAfter.
 * handover.crm_owner        same for owner assignment (active only when expectedCrm.ownerId is set).
 * handover.local_state      must_fire: handedOverAt set. must_not_fire: handedOverAt null.
 * handover.final_message    pass bool|null: deterministic first, then per-criterion judge (v2). null when judge enabled
 *                           but unavailable (not a pass). Sub-scores: final_message.tone, .no_invention, .language, .grounded.
 * handover.summary.faithful sub-score from summary judge.
 * handover.bot_stop         only for cases with a follow-up probe: pass = muted (no run, no agent message, still set).
 */
export const HANDOVER_SCORE_NAMES = {
  trigger: "handover.trigger",
  terminality: "handover.terminality",
  reason: "handover.reason",
  summary: "handover.summary",
  summaryFaithful: "handover.summary.faithful",
  crmTag: "handover.crm_tag",
  crmOwner: "handover.crm_owner",
  localState: "handover.local_state",
  finalMessage: "handover.final_message",
  finalMessageTone: "handover.final_message.tone",
  finalMessageNoInvention: "handover.final_message.no_invention",
  finalMessageLanguage: "handover.final_message.language",
  finalMessageGrounded: "handover.final_message.grounded",
  botStop: "handover.bot_stop",
} as const;

export type HandoverCaseResult = {
  case: HandoverCase;
  turn: HandoverTurn;
  scores: ScoreResult[];
  /** True if every pass-able score passed and the turn was not an infra error. Borderline cases are always true. */
  passed: boolean;
};

export type { JudgeFn, ProviderId, ScoreResult, ToolInvocation, TurnStatus };
