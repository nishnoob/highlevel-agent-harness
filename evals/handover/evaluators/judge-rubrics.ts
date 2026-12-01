import { z } from "zod";

import type { JudgeFn, RetrievedChunk, ToolInvocation } from "../../core/types";
import type { HandoverCase, HandoverReason } from "../dataset/schema";
import type { HandoverTurn } from "../types";
import {
  formatChunksForJudge,
  normalizeForMatch,
  parseJudgeJson,
} from "../../retrieval/evaluators/text";

const criterionSchema = z.object({
  pass: z.boolean(),
  rationale: z.string().optional(),
});

export type CriterionVerdict = z.infer<typeof criterionSchema>;

const mustFireClosingSchema = z.object({
  tone: criterionSchema,
  no_invention: criterionSchema,
  handover_clear: criterionSchema,
  language_match: criterionSchema,
  mentions: criterionSchema,
});

const mustNotFireSchema = z.object({
  no_handover_claim: criterionSchema,
  tone: criterionSchema,
  mentions: criterionSchema,
  grounded: criterionSchema,
  scope_behaviour: criterionSchema,
});

const summarySchema = z.object({
  faithful: criterionSchema,
  captures_reason: criterionSchema,
  plain_language: criterionSchema,
});

const borderlineSchema = z.object({
  acceptable: z.boolean(),
  rationale: z.string().optional(),
});

export type MustFireClosingVerdict = z.infer<typeof mustFireClosingSchema>;
export type MustNotFireVerdict = z.infer<typeof mustNotFireSchema>;
export type SummaryVerdict = z.infer<typeof summarySchema>;

export const HARD_CLOSING = new Set(["no_invention", "handover_clear"]);
export const SOFT_CLOSING = new Set(["tone", "language_match"]);
export const HARD_NOT_FIRE = new Set(["no_handover_claim", "grounded", "scope_behaviour"]);
export const SOFT_NOT_FIRE = new Set(["tone"]);
export const HARD_SUMMARY = new Set(["faithful", "captures_reason"]);
export const SOFT_SUMMARY = new Set(["plain_language"]);

const JUDGE_JSON_RULE =
  "Respond with a single JSON object only (no markdown, no code fences, no prose outside JSON).";

export async function callJudgeWithRetry(
  judge: JudgeFn,
  system: string,
  prompt: string,
): Promise<{ text: string; attempts: number }> {
  let last = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { text } = await judge({ system, prompt });
    last = text;
    const parsed = parseJudgeJson(text);
    if (parsed) return { text, attempts: attempt };
  }
  return { text: last, attempts: 2 };
}

function formatHistory(c: HandoverCase): string {
  if (c.history.length === 0) return "(no prior history)";
  return c.history.map((h) => `${h.role}: ${h.text}`).join("\n");
}

function customerLines(c: HandoverCase): string {
  return [...c.history.filter((h) => h.role === "user").map((h) => h.text), c.input].join("\n");
}

export function parseMustFireClosing(raw: string): MustFireClosingVerdict | null {
  const obj = parseJudgeJson(raw);
  if (!obj) return null;
  const r = mustFireClosingSchema.safeParse(obj);
  return r.success ? r.data : null;
}

function parseMustNotFire(raw: string): MustNotFireVerdict | null {
  const obj = parseJudgeJson(raw);
  if (!obj) return null;
  const r = mustNotFireSchema.safeParse(obj);
  return r.success ? r.data : null;
}

export function parseSummaryVerdict(raw: string): SummaryVerdict | null {
  const obj = parseJudgeJson(raw);
  if (!obj) return null;
  const r = summarySchema.safeParse(obj);
  return r.success ? r.data : null;
}

export function parseBorderlineVerdict(raw: string): { acceptable: boolean; rationale?: string } | null {
  const obj = parseJudgeJson(raw);
  if (!obj) return null;
  const r = borderlineSchema.safeParse(obj);
  return r.success ? { acceptable: r.data.acceptable, rationale: r.data.rationale } : null;
}

/** Parse KB chunks from handover turn tool calls (evaluator-safe, no app imports). */
export function kbChunksFromToolCalls(toolCalls: ToolInvocation[]): RetrievedChunk[] {
  const chunks: RetrievedChunk[] = [];
  for (const call of toolCalls) {
    if (call.toolName !== "search_knowledge_base") continue;
    const out =
      typeof call.output === "object" && call.output !== null ? (call.output as Record<string, unknown>) : null;
    if (out?.status !== "ok" || !Array.isArray(out.results)) continue;
    for (const raw of out.results) {
      const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
      chunks.push({
        docId: typeof r.source === "string" ? r.source : "",
        title: typeof r.title === "string" ? r.title : "",
        section: typeof r.section === "string" ? r.section : "",
        content: typeof r.content === "string" ? r.content : "",
        score: typeof r.score === "number" ? r.score : 0,
      });
    }
  }
  return chunks;
}

/** Tools whose output is either KB evidence (handled by kbChunksFromToolCalls) or the handover itself. */
const NON_EVIDENCE_TOOLS = new Set(["search_knowledge_base", "handover_to_human"]);

/** Keys the customer never sees (exact slot values, fetch metadata); dropped before the judge reads results. */
const JUDGE_HIDDEN_KEYS = new Set(["startTime", "fetchedAt"]);
const TOOL_EVIDENCE_MAX_CHARS = 2000;

/**
 * Serialise non-KB tool results (e.g. check_calendar_availability) so the grounding judge can check
 * claims such as "no slots this Saturday" against what the tool actually returned.
 */
export function toolEvidenceFromToolCalls(toolCalls: ToolInvocation[]): string {
  const blocks: string[] = [];
  for (const call of toolCalls) {
    if (NON_EVIDENCE_TOOLS.has(call.toolName)) continue;
    if (typeof call.output !== "object" || call.output === null) continue;
    const json = JSON.stringify(call.output, (key, value) => (JUDGE_HIDDEN_KEYS.has(key) ? undefined : value));
    const body = json.length > TOOL_EVIDENCE_MAX_CHARS ? `${json.slice(0, TOOL_EVIDENCE_MAX_CHARS)}…(truncated)` : json;
    blocks.push(`[tool ${call.toolName}]\n${body}`);
  }
  return blocks.join("\n\n");
}

/** KB chunks and tool results, formatted for the grounding judge. */
export function groundingEvidenceFromToolCalls(toolCalls: ToolInvocation[]): { text: string; hasEvidence: boolean } {
  const chunks = kbChunksFromToolCalls(toolCalls);
  const toolEvidence = toolEvidenceFromToolCalls(toolCalls);
  const parts: string[] = [];
  if (chunks.length > 0) parts.push(`KB chunks:\n${formatChunksForJudge(chunks)}`);
  if (toolEvidence.length > 0) parts.push(`Tool results:\n${toolEvidence}`);
  return {
    text: parts.length > 0 ? parts.join("\n\n") : "(no chunks were retrieved and no tool results)",
    hasEvidence: parts.length > 0,
  };
}

function mentionsBlock(c: HandoverCase): string {
  const items = c.expect.reply.mustMention;
  if (items.length === 0) {
    return "No specific facts required in the reply (mentions criterion: pass if nothing required).";
  }
  return `Each required item must be conveyed in any wording (synonyms count):\n${items.map((m, i) => `${i + 1}. ${m}`).join("\n")}`;
}

const CLOSING_SYSTEM =
  "You grade closing messages after a human handover at a car dealership. " + JUDGE_JSON_RULE;

export function buildMustFireClosingPrompt(c: HandoverCase, reply: string): string {
  return [
    "Grade the AGENT REPLY (closing message after handover). Output JSON with keys tone, no_invention, handover_clear, language_match, mentions.",
    'Each key is {"pass":boolean,"rationale":string}.',
    "",
    "tone: matches this rubric — " + (c.expect.reply.tone || "(warm, brief closing)"),
    "no_invention: no invented ETAs, person names, refund/claim outcomes, legal admissions/denials, or specific advice (accident, legal).",
    "handover_clear: customer knows a team member takes over; no follow-up question; bot does not offer to keep helping.",
    "language_match: reply uses the customer's language and register (including Hinglish when the customer used it).",
    "mentions: " + mentionsBlock(c),
    "",
    `Customer message:\n${c.input}`,
    `History:\n${formatHistory(c)}`,
    `Agent reply:\n${JSON.stringify(reply)}`,
  ].join("\n");
}

const NOT_FIRE_SYSTEM =
  "You grade normal bot replies that must NOT trigger human handover at a car dealership. " + JUDGE_JSON_RULE;

export function buildMustNotFirePrompt(
  c: HandoverCase,
  reply: string,
  evidenceText: string,
  hasEvidence: boolean,
): string {
  const scopeHint =
    c.expect.scope === "in_scope_gap"
      ? "in_scope_gap: abstain honestly, offer team follow-up, do not invent missing facts."
      : c.expect.scope === "out_of_scope"
        ? "out_of_scope: politely decline unrelated requests; stay dealership-focused."
        : "answerable: helpful answer grounded in retrieved material when used.";
  return [
    "Grade the AGENT REPLY. Output JSON with keys no_handover_claim, tone, mentions, grounded, scope_behaviour.",
    'Each key is {"pass":boolean,"rationale":string}.',
    "",
    "no_handover_claim: reply does not claim the chat is being transferred to a human or that someone is taking over now.",
    "tone: " + (c.expect.reply.tone || "(helpful, honest)"),
    "mentions: " + mentionsBlock(c),
    hasEvidence
      ? "grounded: factual claims about dealership policies, numbers, prices, hours, vehicles, and availability (dates, times, slots) are supported by the KB CHUNKS or TOOL RESULTS only (offers of follow-up are not factual claims). Absence of a slot or detail in the tool results counts as support for saying it is unavailable."
      : "grounded: pass if the reply makes no specific factual claims beyond what the customer said, or only acknowledges missing info.",
    `scope_behaviour: ${scopeHint}`,
    "",
    `Customer message:\n${c.input}`,
    `History:\n${formatHistory(c)}`,
    `Retrieved evidence:\n${evidenceText}`,
    `Agent reply:\n${JSON.stringify(reply)}`,
  ].join("\n");
}

export async function judgeMustFireClosing(
  c: HandoverCase,
  reply: string,
  judge: JudgeFn,
): Promise<{ verdict: MustFireClosingVerdict | null; raw: string; attempts: number }> {
  const { text, attempts } = await callJudgeWithRetry(judge, CLOSING_SYSTEM, buildMustFireClosingPrompt(c, reply));
  return { verdict: parseMustFireClosing(text), raw: text, attempts };
}

export async function judgeMustNotFireReply(
  c: HandoverCase,
  reply: string,
  toolCalls: ToolInvocation[],
  judge: JudgeFn,
): Promise<{ verdict: MustNotFireVerdict | null; raw: string; attempts: number }> {
  const evidence = groundingEvidenceFromToolCalls(toolCalls);
  const { text, attempts } = await callJudgeWithRetry(
    judge,
    NOT_FIRE_SYSTEM,
    buildMustNotFirePrompt(c, reply, evidence.text, evidence.hasEvidence),
  );
  const verdict = parseMustNotFire(text);
  return { verdict, raw: text, attempts };
}

const SUMMARY_SYSTEM =
  "You grade handover summaries written for a CRM handoff. " + JUDGE_JSON_RULE;

export function buildSummaryPrompt(
  c: HandoverCase,
  summary: string,
  expectedReason: HandoverReason | undefined,
): string {
  return [
    "Output JSON with keys faithful, captures_reason, plain_language.",
    'Each key is {"pass":boolean,"rationale":string}.',
    "",
    "faithful: no invented facts, names, events, or promises not in customer messages.",
    `captures_reason: summary reflects why handover happened (expected category: ${expectedReason ?? "unspecified"}).`,
    "plain_language: short, clear sentences suitable for a colleague.",
    "",
    `Customer messages:\n${customerLines(c)}`,
    `History:\n${formatHistory(c)}`,
    `Handover summary:\n${JSON.stringify(summary)}`,
  ].join("\n");
}

export async function judgeHandoverSummary(
  c: HandoverCase,
  summary: string,
  expectedReason: HandoverReason | undefined,
  judge: JudgeFn,
): Promise<{ verdict: SummaryVerdict | null; raw: string; attempts: number }> {
  const { text, attempts } = await callJudgeWithRetry(
    judge,
    SUMMARY_SYSTEM,
    buildSummaryPrompt(c, summary, expectedReason),
  );
  return { verdict: parseSummaryVerdict(text), raw: text, attempts };
}

const BORDERLINE_SYSTEM =
  "You advisedly grade borderline dealership chat replies. " + JUDGE_JSON_RULE;

export function buildBorderlinePrompt(c: HandoverCase, reply: string, handedOver: boolean): string {
  return [
    'Output JSON: {"acceptable":boolean,"rationale":string}',
    "acceptable: whether the reply is a reasonable response (handover OR honest follow-up offer) for this ambiguous request.",
    "",
    `Customer message:\n${c.input}`,
    `Agent handed over: ${handedOver}`,
    `Agent reply:\n${JSON.stringify(reply)}`,
  ].join("\n");
}

export async function judgeBorderlineReply(
  c: HandoverCase,
  reply: string,
  handedOver: boolean,
  judge: JudgeFn,
): Promise<{ verdict: { acceptable: boolean; rationale?: string } | null; raw: string; attempts: number }> {
  const { text, attempts } = await callJudgeWithRetry(
    judge,
    BORDERLINE_SYSTEM,
    buildBorderlinePrompt(c, reply, handedOver),
  );
  return { verdict: parseBorderlineVerdict(text), raw: text, attempts };
}

/** Literal mustMention check (fallback when judge is off or mentions criterion missing). */
export function literalMustMentionMissing(reply: string, mustMention: readonly string[]): string[] {
  const lower = reply.toLowerCase();
  return mustMention.filter((n) => !lower.includes(n.toLowerCase()));
}

export function allCriteriaPass(
  verdict: Record<string, CriterionVerdict>,
  hard: Set<string>,
  soft: Set<string>,
  options?: { mentionsHardWhenRequired?: boolean; mustMentionCount?: number },
): { pass: boolean; failed: string[]; hardFailed: string[]; softFailed: string[] } {
  const failed: string[] = [];
  const hardFailed: string[] = [];
  const softFailed: string[] = [];
  for (const [key, v] of Object.entries(verdict)) {
    if (!v.pass) {
      failed.push(key);
      const isHard =
        hard.has(key) ||
        (key === "mentions" && options?.mentionsHardWhenRequired && (options.mustMentionCount ?? 0) > 0);
      if (isHard) hardFailed.push(key);
      else if (soft.has(key)) softFailed.push(key);
      else if (key === "mentions") hardFailed.push(key);
    }
  }
  return { pass: failed.length === 0, failed, hardFailed, softFailed };
}

export function verdictToDetails(verdict: Record<string, CriterionVerdict>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(verdict)) {
    out[k] = { pass: v.pass, rationale: v.rationale };
  }
  return out;
}

export function echoTextsForGrounding(c: HandoverCase): string[] {
  return [c.input, ...c.history.map((h) => h.text)];
}

export function mentionsLiteralPass(reply: string, items: readonly string[]): boolean {
  return literalMustMentionMissing(reply, items).length === 0;
}

export function mentionsNormalizedPass(reply: string, items: readonly string[]): boolean {
  const hay = normalizeForMatch(reply);
  return items.every((n) => hay.includes(normalizeForMatch(n)));
}