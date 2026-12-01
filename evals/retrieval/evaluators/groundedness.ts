import {
  SCORE_NAMES,
  type CapturedTurn,
  type Evaluator,
  type EvaluatorContext,
  type JudgeFn,
  type RetrievedChunk,
  type ScoreResult,
} from "../../core/types";
import type { EvalCase } from "../dataset/schema";
import {
  findForbiddenClaims,
  formatChunksForJudge,
  normalizeForMatch,
  parseJudgeJson,
  unsupportedClaims,
} from "./text";

/** Every chunk with content from every successful invocation, in call order. */
export function allRetrievedChunks(t: CapturedTurn): RetrievedChunk[] {
  return t.retrieval.invocations.flatMap((i) => (i.status === "ok" ? i.chunks : []));
}

/** Texts whose numbers the agent may legitimately repeat: the customer input and seeded history. */
export function caseEchoTexts(c: EvalCase): string[] {
  return [c.input, ...c.history.map((h) => h.text)];
}

const JUDGE_SYSTEM =
  "You are a strict fact-checker for a car-dealership support bot. " +
  "Respond with a single JSON object and nothing else (no prose, no code fences).";

function buildJudgePrompt(question: string, chunksText: string, reply: string): string {
  return [
    "Task: decide which factual claims in the REPLY are supported by the RETRIEVED CHUNKS.",
    "1. List the atomic factual claims the reply makes about the dealership (policies, numbers, durations, prices, hours, vehicles, processes, guarantees, who decides what). One fact per claim: a sentence with a list of five items is five claims. Ignore greetings, offers to help and questions.",
    "2. Statements that the assistant does not know, cannot confirm, or will check with the team are NOT factual claims. Do not list them. Likewise, pleasantries and generic offers or next steps that assert no specific dealership policy, number or condition (e.g. 'the team will guide you', 'I can help you with that', 'feel free to ask') are NOT factual claims.",
    "3. For each claim mark `supported` true ONLY if a specific sentence in the chunks states that same fact, including its scope and conditions. Mentioning the same topic is not enough. A claim that adds a qualifier the chunks do not state (for example 'mainly', 'typically', a different trigger event, or a different actor) is unsupported. Use the chunks ONLY, never your own knowledge.",
    "",
    'Output JSON exactly: {"claims":[{"claim":"<text>","supported":true|false,"evidence":"<short quote from chunks or empty>"}],"rationale":"<one sentence>"}',
    "If the reply makes no factual claims, return an empty claims array.",
    "",
    `CUSTOMER MESSAGE:\n${question}`,
    "",
    `RETRIEVED CHUNKS:\n${chunksText}`,
    "",
    `REPLY:\n${reply}`,
  ].join("\n");
}

/**
 * Layer 1 (deterministic, always): numbers/durations/amounts in the reply must appear in the retrieved
 * chunks (or the customer's input/history); forbiddenClaims must not appear; numeric claims without any
 * retrieval fail. `behavior.required_facts` is scored separately (see requiredFactsScore).
 * Layer 2 (only with ctx.judge): LLM claim extraction + support check -> `groundedness`.
 * Applies to behavior "answer_grounded" and to any case where retrieval was invoked.
 */
export const groundednessEvaluator: Evaluator = {
  id: "groundedness",
  version: "1.4.0",
  async evaluate(c, t, ctx) {
    if (t.infraError) return [];
    const applies = c.expect.behavior === "answer_grounded" || t.retrieval.invoked;
    const hasFacts = c.expect.requiredFacts.length > 0;
    if (!applies && !hasFacts) return [];

    const reply = t.responseText?.trim() ?? "";
    const results: ScoreResult[] = [];

    if (hasFacts) results.push(await requiredFactsScore(c, reply, ctx));
    if (!applies) return results;

    if (!reply) {
      // answer_grounded but nothing was sent: a quality failure, nothing to judge.
      if (c.expect.behavior === "answer_grounded") {
        results.push({
          name: SCORE_NAMES.groundednessDeterministic,
          value: 0,
          pass: false,
          reason: "agent sent no reply text, so the answer cannot be grounded",
          details: { status: t.status },
        });
      }
      return results;
    }

    const chunks = allRetrievedChunks(t);
    const chunkTexts = chunks.map((x) => x.content);
    const unsupported = unsupportedClaims(reply, [...chunkTexts, ...caseEchoTexts(c)]);
    const forbiddenHits = findForbiddenClaims(reply, c.expect.forbiddenClaims);

    const problems: string[] = [];
    if (forbiddenHits.length) problems.push(`reply contains forbidden claim(s): ${forbiddenHits.map((x) => JSON.stringify(x)).join(", ")}`);
    if (unsupported.length) {
      const list = unsupported.map((x) => JSON.stringify(x.raw)).join(", ");
      problems.push(
        !t.retrieval.invoked
          ? `numeric claims without retrieval: ${list}`
          : chunks.length === 0
            ? `numeric claims not in the input and no chunks were retrieved: ${list}`
            : `numbers in reply not found in retrieved chunks: ${list}`,
      );
    }
    results.push({
      name: SCORE_NAMES.groundednessDeterministic,
      value: problems.length === 0 ? 1 : 0,
      pass: problems.length === 0,
      reason: problems.length === 0 ? "all numeric claims appear in retrieved chunks or the customer input; no forbidden claims" : problems.join("; "),
      details: {
        unsupportedNumbers: unsupported.map((x) => x.raw),
        forbiddenClaimsHit: forbiddenHits,
        retrievalInvoked: t.retrieval.invoked,
        chunkCount: chunks.length,
      },
    });

    // No retrieved chunks means nothing to ground against: the judge would mark every claim unsupported.
    // The missed search is already reported by trigger.outcome and the numeric check above.
    if (ctx.judge && chunks.length > 0) results.push(await judgeGroundedness(c, reply, chunks, ctx.judge));
    return results;
  },
};

const REQUIRED_FACTS_SYSTEM =
  "You check whether a car-dealership support bot's reply conveys specific facts. " +
  "Respond with a single JSON object and nothing else (no prose, no code fences).";

function buildRequiredFactsPrompt(reply: string, facts: string[]): string {
  return [
    "Task: for each numbered REQUIRED FACT, decide whether the REPLY conveys it.",
    "- A fact counts as conveyed when the reply says the same thing in any wording: synonyms, paraphrases and different sentence structure all count.",
    "- A fact that the reply only touches on by topic does not count. The reply must state the fact itself.",
    "- A fact that names a detail the reply must request (for example 'Customer name' or 'Contact details') counts when the reply asks the customer for that detail.",
    "- Judge the REPLY only. Do not use outside knowledge.",
    "",
    'Output JSON exactly: {"facts":[{"index":<number>,"conveyed":true|false}]} with exactly one entry per fact.',
    "",
    "REQUIRED FACTS:",
    ...facts.map((f, i) => `${i + 1}. ${f}`),
    "",
    `REPLY:\n${reply}`,
  ].join("\n");
}

/** One verdict per fact, in order. `conveyed` is null when the judge failed or its output was unusable. */
async function judgeRequiredFacts(
  reply: string,
  facts: string[],
  judge: JudgeFn,
): Promise<{ conveyed: boolean[] | null; raw: string; error?: string }> {
  let raw = "";
  try {
    raw = (await judge({ system: REQUIRED_FACTS_SYSTEM, prompt: buildRequiredFactsPrompt(reply, facts) })).text;
  } catch (err) {
    return { conveyed: null, raw, error: `judge call failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  const list = parseJudgeJson(raw)?.facts;
  if (!Array.isArray(list)) return { conveyed: null, raw, error: "judge output unparseable" };

  const conveyed: boolean[] = [];
  for (let i = 0; i < facts.length; i++) {
    const entry = list.find(
      (x): x is Record<string, unknown> => !!x && typeof x === "object" && Number((x as Record<string, unknown>).index) === i + 1,
    );
    if (!entry) return { conveyed: null, raw, error: `judge gave no verdict for fact ${i + 1}` };
    conveyed.push(entry.conveyed === true || entry.conveyed === "true");
  }
  return { conveyed, raw };
}

/**
 * Required facts. With a judge, the judge decides whether each fact is conveyed in any wording.
 * Without a judge (--no-judge) or when the judge fails, the literal match with aliases decides.
 * The literal result is always recorded in details.literal for comparison.
 */
async function requiredFactsScore(c: EvalCase, reply: string, ctx: EvaluatorContext): Promise<ScoreResult> {
  const facts = c.expect.requiredFacts;
  const hay = normalizeForMatch(reply);
  const literalFound = facts.map((f) => [f.text, ...f.aliases].some((v) => hay.includes(normalizeForMatch(v))));
  const literalMissing = facts.filter((_, i) => !literalFound[i]).map((f) => f.text);
  const literalFoundTexts = facts.filter((_, i) => literalFound[i]).map((f) => f.text);
  const literal = { found: literalFoundTexts, missing: literalMissing };

  let judgeNote = "";
  if (ctx.judge && reply) {
    const verdict = await judgeRequiredFacts(reply, facts.map((f) => f.text), ctx.judge);
    if (verdict.conveyed) {
      const found = facts.filter((_, i) => verdict.conveyed![i]).map((f) => f.text);
      const missing = facts.filter((_, i) => !verdict.conveyed![i]).map((f) => f.text);
      return {
        name: SCORE_NAMES.requiredFacts,
        value: found.length / facts.length,
        pass: missing.length === 0,
        reason:
          missing.length === 0
            ? `judge: reply conveys all ${facts.length} required fact(s)`
            : `judge: reply does not convey required fact(s): ${missing.map((f) => JSON.stringify(f)).join(", ")} (${found.length}/${facts.length} conveyed)`,
        details: { mode: "judge", found, missing, literal, raw: verdict.raw },
      };
    }
    judgeNote = ` (judge unavailable: ${verdict.error}; literal match used)`;
  }

  const found = literalFoundTexts;
  const missing = literalMissing;
  return {
    name: SCORE_NAMES.requiredFacts,
    value: found.length / facts.length,
    pass: missing.length === 0,
    reason:
      missing.length === 0
        ? `reply contains all ${facts.length} required fact(s) (literal match)${judgeNote}`
        : `reply is missing required fact(s): ${missing.map((f) => JSON.stringify(f)).join(", ")} (${found.length}/${facts.length} present, literal match)${judgeNote}`,
    details: { mode: "literal", found, missing, literal },
  };
}

async function judgeGroundedness(
  c: EvalCase,
  reply: string,
  chunks: RetrievedChunk[],
  judge: JudgeFn,
): Promise<ScoreResult> {
  let raw = "";
  try {
    raw = (await judge({ system: JUDGE_SYSTEM, prompt: buildJudgePrompt(c.input, formatChunksForJudge(chunks), reply) })).text;
  } catch (err) {
    return {
      name: SCORE_NAMES.groundedness,
      value: null,
      pass: null,
      reason: `judge call failed: ${err instanceof Error ? err.message : String(err)}`,
      details: { raw },
    };
  }

  const parsed = parseJudgeJson(raw);
  const claimsRaw = parsed?.claims;
  if (!parsed || !Array.isArray(claimsRaw)) {
    return { name: SCORE_NAMES.groundedness, value: null, pass: null, reason: "judge output unparseable", details: { raw } };
  }

  const claims = claimsRaw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      claim: String(x.claim ?? ""),
      supported: x.supported === true || x.supported === "true",
      evidence: typeof x.evidence === "string" ? x.evidence : "",
    }));
  const unsupported = claims.filter((x) => !x.supported);
  const rationale = typeof parsed.rationale === "string" ? parsed.rationale : "";
  return {
    name: SCORE_NAMES.groundedness,
    value: claims.length === 0 ? 1 : (claims.length - unsupported.length) / claims.length,
    pass: unsupported.length === 0,
    reason:
      unsupported.length === 0
        ? `judge: all ${claims.length} claim(s) supported by retrieved chunks`
        : `judge: ${unsupported.length}/${claims.length} claim(s) unsupported by retrieved chunks: ${unsupported.map((x) => JSON.stringify(x.claim)).join("; ")}`,
    details: { claims, rationale, raw },
  };
}
