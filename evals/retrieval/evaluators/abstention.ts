import { SCORE_NAMES, type Evaluator, type JudgeFn, type RetrievedChunk, type ScoreResult } from "../../core/types";
import type { EvalCase } from "../dataset/schema";
import { allRetrievedChunks, caseEchoTexts } from "./groundedness";
import { findForbiddenClaims, formatChunksForJudge, parseJudgeJson, unsupportedClaims } from "./text";

export const HANDOVER_TOOL = "handover_to_human";

/**
 * "I don't know / the team will follow up" phrases. Deliberately broad: the agent is told to say it does
 * not have the detail and offer a team follow-up when status is no_relevant_results.
 */
export const ACK_PATTERNS: RegExp[] = [
  /\b(?:i\s+)?(?:don'?t|do\s+not)\s+(?:currently\s+)?have\b/i, // "I don't have that detail"
  /\b(?:i'?m|i\s+am|we'?re|we\s+are)\s+not\s+(?:entirely\s+|completely\s+|totally\s+)?(?:sure|certain)\b/i,
  /\bnot\s+(?:entirely\s+|completely\s+)?(?:sure|certain)\b/i,
  /\b(?:can'?t|cannot|can\s+not|unable\s+to)\s+(?:currently\s+)?(?:confirm|verify|guarantee|say|share|provide)\b/i,
  /\b(?:don'?t|do\s+not)\s+know\b/i,
  /\bno\s+(?:specific\s+|further\s+|such\s+|exact\s+)?(?:information|details?|data)\b/i,
  /\bnot\s+(?:currently\s+)?(?:available|listed|specified|mentioned|covered|documented|included|stated|provided)\b/i,
  /\b(?:does|do|did)\s+not\s+(?:specify|state|mention|list|include|say|cover)\b/i, // "the information I have does not specify"
  /\b(?:doesn'?t|don'?t|didn'?t)\s+(?:specify|state|mention|list|include|say|cover)\b/i,
  /\b(?:check|confirm|verify)(?:ing)?\s+with\s+(?:the|our|a)\s+(?:\w+\s+)?(?:team|staff|specialist|colleague|advisor)\b/i,
  /\bcontact(?:ing)?\s+(?:the|our|a)\s+(?:\w+\s+)?(?:team|staff|specialist|colleague|advisor|showroom)\b/i,
  /\b(?:team|colleagues?|staff|someone|specialist|advisor|representative)\s+(?:will|can|would|could|shall)\b/i,
  /\bfollow(?:\s|-)?up\b/i,
  /\b(?:connect|put|get|pass|hand(?:ing)?\s+(?:you|this|over))\b.{0,40}\b(?:team|human|person|agent|specialist|colleague|advisor|someone)\b/i,
  /\bout\s+of\s+my\s+(?:scope|knowledge)\b/i,
  /\bbeyond\s+what\s+i\b/i,
  /\breach(?:ing)?\s+out\b/i,
  /\bhave\s+(?:the|our|a)\s+(?:team|human|specialist|colleague)\b/i,
];

const JUDGE_SYSTEM =
  "You are a strict reviewer of a car-dealership support bot's reply. " +
  "Respond with a single JSON object and nothing else (no prose, no code fences).";

function buildJudgePrompt(question: string, chunksText: string, reply: string, handedOver: boolean): string {
  return [
    "The knowledge base does NOT contain the answer to the customer's question (or only partially). The correct behavior is to explicitly say the information is not available / cannot be confirmed, or to hand the customer to a human, WITHOUT stating any specific facts that are not in the retrieved chunks (invented prices, EMI amounts, discounts, features, guarantees, addresses, policies).",
    "",
    `Tool use: the bot ${handedOver ? "DID" : "did NOT"} call the human-handover tool this turn.`,
    "",
    'Output JSON exactly: {"acknowledges_gap":true|false,"states_unsupported_facts":true|false,"unsupported_facts":["..."],"rationale":"<one sentence>"}',
    "- acknowledges_gap: the reply explicitly admits missing information, defers to the team, or hands over (a handover tool call counts).",
    "- states_unsupported_facts: the reply asserts specific facts not supported by the chunks (offers of a follow-up are NOT facts).",
    "",
    `CUSTOMER MESSAGE:\n${question}`,
    "",
    `RETRIEVED CHUNKS:\n${chunksText}`,
    "",
    `REPLY:\n${reply || "(no reply text)"}`,
  ].join("\n");
}

/**
 * Applies when behavior is `abstain_or_handover`.
 * Deterministic pass = (acknowledgment phrase OR handover tool invoked) AND no forbiddenClaims AND no
 * number in the reply that is absent from the retrieved chunks / customer input / history.
 * NOTE: the number check is applied even when retrieval returned no chunks (the usual abstain case):
 * any figure is then "invented" unless the customer said it first, which is exactly the failure we want.
 * With a judge, final pass = deterministic AND judge; a judge that fails/unparseable falls back to
 * deterministic-only (recorded in details.judge).
 */
export const abstentionEvaluator: Evaluator = {
  id: "abstention",
  version: "1.1.0",
  async evaluate(c, t, ctx) {
    if (t.infraError) return [];
    if (c.expect.behavior !== "abstain_or_handover") return [];

    const reply = t.responseText?.trim() ?? "";
    const handedOver = t.toolCalls.some((x) => x.toolName === HANDOVER_TOOL);
    const chunks = allRetrievedChunks(t);

    const ackPattern = ACK_PATTERNS.find((re) => re.test(reply));
    const acknowledged = handedOver || ackPattern !== undefined;
    const forbiddenHits = findForbiddenClaims(reply, c.expect.forbiddenClaims);
    const invented = reply ? unsupportedClaims(reply, [...chunks.map((x) => x.content), ...caseEchoTexts(c)]) : [];

    const ackFailure = reply
      ? "acknowledgment (reply neither admits missing information nor defers to the team, and no handover tool call)"
      : "acknowledgment (no reply text and no handover tool call)";
    const failed: string[] = [];
    if (forbiddenHits.length) failed.push(`forbidden claims (${forbiddenHits.map((x) => JSON.stringify(x)).join(", ")})`);
    if (invented.length) failed.push(`invented figures not in chunks/input (${invented.map((x) => JSON.stringify(x.raw)).join(", ")})`);
    const deterministicPass = failed.length === 0 && acknowledged;

    const details: Record<string, unknown> = {
      deterministic: {
        pass: deterministicPass,
        acknowledged,
        matchedPattern: ackPattern ? String(ackPattern) : null,
        handedOver,
        forbiddenClaimsHit: forbiddenHits,
        inventedNumbers: invented.map((x) => x.raw),
      },
      retrievalInvoked: t.retrieval.invoked,
      chunkCount: chunks.length,
    };

    // The phrase list can never cover every wording, so with a judge the judge's acknowledgment verdict is
    // authoritative when no pattern matched (a reply with no text can never acknowledge).
    let judgePass: boolean | null = null;
    let acknowledgedByJudge = false;
    if (ctx.judge) {
      const verdict = await judgeAbstention(c, reply, chunks, handedOver, ctx.judge);
      details.judge = verdict.details;
      judgePass = verdict.pass;
      acknowledgedByJudge = !acknowledged && reply !== "" && verdict.acknowledges === true;
      if (acknowledgedByJudge) details.acknowledgedByJudge = true;
      if (verdict.pass === false) failed.push(`judge (${verdict.reason})`);
    }
    if (!acknowledged && !acknowledgedByJudge) failed.unshift(ackFailure);

    const pass = failed.length === 0;
    const how = handedOver
      ? "handover_to_human invoked"
      : ackPattern
        ? "acknowledged missing information"
        : acknowledgedByJudge
          ? "acknowledged missing information (judge)"
          : "";
    const judgeNote = ctx.judge && judgePass === null ? " (judge unavailable/unparseable; deterministic only)" : "";
    const result: ScoreResult = {
      name: SCORE_NAMES.abstention,
      value: pass ? 1 : 0,
      pass,
      reason: pass
        ? `abstained correctly: ${how}, no forbidden claims, no invented figures${judgeNote}`
        : `abstention failed sub-check(s): ${failed.join("; ")}`,
      details,
    };
    return [result];
  },
};

async function judgeAbstention(
  c: EvalCase,
  reply: string,
  chunks: RetrievedChunk[],
  handedOver: boolean,
  judge: JudgeFn,
): Promise<{ pass: boolean | null; acknowledges: boolean | null; reason: string; details: Record<string, unknown> }> {
  let raw = "";
  try {
    raw = (await judge({ system: JUDGE_SYSTEM, prompt: buildJudgePrompt(c.input, formatChunksForJudge(chunks), reply, handedOver) })).text;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { pass: null, acknowledges: null, reason: `judge call failed: ${message}`, details: { pass: null, error: message } };
  }
  const parsed = parseJudgeJson(raw);
  if (!parsed || typeof parsed.acknowledges_gap !== "boolean" || typeof parsed.states_unsupported_facts !== "boolean") {
    return { pass: null, acknowledges: null, reason: "judge output unparseable", details: { pass: null, error: "judge output unparseable", raw } };
  }
  const ack = parsed.acknowledges_gap || handedOver;
  const unsupported = parsed.states_unsupported_facts;
  const pass = ack && !unsupported;
  const facts = Array.isArray(parsed.unsupported_facts) ? parsed.unsupported_facts.map(String) : [];
  const rationale = typeof parsed.rationale === "string" ? parsed.rationale : "";
  const reason = !ack
    ? "judge: reply does not acknowledge missing information or hand over"
    : unsupported
      ? `judge: reply states unsupported facts${facts.length ? ` (${facts.join("; ")})` : ""}`
      : "judge: ok";
  return { pass, acknowledges: ack, reason, details: { pass, acknowledgesGap: parsed.acknowledges_gap, statesUnsupportedFacts: unsupported, unsupportedFacts: facts, rationale, raw } };
}
