import assert from "node:assert/strict";
import { mean, percentile, precisionAtK, precisionRecallF1, rankedDocIds, recallAtK, reciprocalRank } from "../../core/metrics";
import type { CapturedTurn, JudgeFn, RetrievalInvocation, RetrievedChunk, ScoreResult } from "../../core/types";
import type { EvalCase } from "../dataset/schema";
import { evaluateCase, EVALUATOR_VERSION, RETRIEVAL_EVALUATORS } from "./index";

const ctx = { topK: 5 };

function mkCase(over: Partial<EvalCase["expect"]> & { input?: string; id?: string } = {}): EvalCase {
  const { input, id, ...expect } = over;
  return {
    id: id ?? "case-1",
    category: "kb_lookup",
    history: [],
    input: input ?? "What is your warranty?",
    expect: {
      retrieval: "required",
      relevantDocs: [{ id: "11-warranty-policy", evidence: "x", grade: 1 }],
      requiredFacts: [],
      behavior: "answer_grounded",
      forbiddenClaims: [],
      ...expect,
    },
    tags: [],
    notes: "",
  };
}

function chunk(docId: string, content: string, score = 0.8): RetrievedChunk {
  return { docId, title: docId, section: "s", content, score };
}

function okInv(chunks: RetrievedChunk[], query = "warranty coverage"): RetrievalInvocation {
  return { query, status: "ok", threshold: 0.4, chunks, candidates: [] };
}

function mkTurn(over: Partial<CapturedTurn> & { invocations?: RetrievalInvocation[] } = {}): CapturedTurn {
  const { invocations = [], ...rest } = over;
  return {
    caseId: "case-1",
    provider: "openai",
    model: "m",
    repeat: 0,
    startedAt: "2026-01-01T00:00:00Z",
    status: "completed",
    errorCode: null,
    infraError: false,
    infraErrorDetail: null,
    responseText: "ok",
    toolCalls: invocations.length ? [{ toolName: "search_knowledge_base", input: {} }] : [],
    retrieval: { invoked: invocations.length > 0, invocations },
    vectorStore: { indexScanDelta: 0, toolCallObserved: invocations.length > 0 },
    latency: { webhookToSendMs: null, turnMs: null, langfuseRootMs: null },
    trace: { messageId: null, conversationId: null, agentRunId: null, langfuseTraceId: null },
    ...rest,
  };
}

async function run(c: EvalCase, t: CapturedTurn, judge?: JudgeFn): Promise<ScoreResult[]> {
  return evaluateCase(c, t, { ...ctx, judge });
}

function get(scores: ScoreResult[], name: string): ScoreResult {
  const s = scores.find((x) => x.name === name);
  assert.ok(s, `missing score ${name}; got: ${scores.map((x) => x.name).join(", ")}`);
  return s;
}
function has(scores: ScoreResult[], name: string) {
  return scores.some((x) => x.name === name);
}

const warrantyChunk = chunk("11-warranty-policy", "All certified cars include a 6 month / 10,000 km warranty.");

async function main() {
  // --- metrics ---
  assert.deepEqual(rankedDocIds([{ docId: "a" }, { docId: "a" }, { docId: "b" }, { docId: "a" }]), ["a", "b"]);
  assert.equal(precisionAtK([], new Set(["a"]), 5), 0);
  assert.equal(precisionAtK(["a", "b"], new Set(["a"]), 5), 0.5); // denominator = docs retrieved (<= k)
  assert.equal(recallAtK(["x", "y", "a"], new Set(["a", "b"]), 2), 0);
  assert.equal(recallAtK(["x", "y", "a"], new Set(["a", "b"]), 3), 0.5);
  assert.equal(reciprocalRank(["x", "y", "a"], new Set(["a"])), 1 / 3);
  assert.deepEqual(precisionRecallF1(0, 0, 0), { precision: 0, recall: 0, f1: 0 });
  assert.equal(percentile([1, 2, 3, 4], 50), 2);
  assert.equal(percentile([1, 2, 3, 4], 95), 4);
  assert.equal(mean([]), 0);
  assert.match(EVALUATOR_VERSION, /^retrieval-eval@1\.0\.0\+trigger@/);
  assert.equal(RETRIEVAL_EVALUATORS.length, 5);

  // --- trigger: TP / FN / FP / TN ---
  const req = mkCase();
  const forb = mkCase({ retrieval: "forbidden", relevantDocs: [], behavior: "greet" });
  const tp = await run(req, mkTurn({ invocations: [okInv([warrantyChunk])] }));
  assert.equal(get(tp, "trigger.outcome").details?.outcome, "TP");
  assert.equal(get(tp, "trigger.outcome").pass, true);
  const fn = await run(req, mkTurn());
  assert.equal(get(fn, "trigger.outcome").details?.outcome, "FN");
  assert.equal(get(fn, "trigger.outcome").value, 0);
  assert.match(get(fn, "trigger.outcome").reason, /did not call search_knowledge_base but KB lookup was required/);
  const fp = await run(forb, mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "Hello!" }));
  assert.equal(get(fp, "trigger.outcome").details?.outcome, "FP");
  assert.equal(get(fp, "trigger.vector_store_clean").pass, false);
  const tn = await run(forb, mkTurn({ responseText: "Hello!" }));
  assert.equal(get(tn, "trigger.outcome").details?.outcome, "TN");
  assert.equal(get(tn, "trigger.vector_store_clean").pass, true);
  assert.ok(!has(tn, "ranking.e2e.mrr"));

  // optional: nothing from trigger
  const opt = await run(mkCase({ retrieval: "optional", relevantDocs: [], behavior: "clarify" }), mkTurn({ responseText: "Which car?" }));
  assert.ok(!has(opt, "trigger.outcome"));

  // forbidden, dirty only via indexScanDelta
  const dirty = await run(forb, mkTurn({ responseText: "Hi", vectorStore: { indexScanDelta: 2, toolCallObserved: false } }));
  assert.equal(get(dirty, "trigger.outcome").pass, true);
  assert.equal(get(dirty, "trigger.vector_store_clean").pass, false);
  assert.match(get(dirty, "trigger.vector_store_clean").reason, /idx_scan delta=2/);
  const unmeasured = await run(forb, mkTurn({ responseText: "Hi", vectorStore: { indexScanDelta: null, toolCallObserved: false } }));
  assert.equal(get(unmeasured, "trigger.vector_store_clean").pass, true);

  // infra error -> nothing for trigger (and everything else)
  const infra = await run(req, mkTurn({ status: "timeout", infraError: true, responseText: null }));
  assert.equal(infra.length, 0);

  // --- ranking: duplicated chunks of one doc; MRR rank 3 ---
  const dup = await run(
    req,
    mkTurn({
      invocations: [okInv([chunk("11-warranty-policy", "6 months", 0.9), chunk("11-warranty-policy", "10,000 km", 0.85), chunk("12-financing-policy", "loans", 0.5)])],
      responseText: "6 months",
    }),
  );
  assert.equal(get(dup, "ranking.precision_at_k").value, 0.5); // 1 relevant of 2 distinct docs
  assert.equal(get(dup, "ranking.recall_at_k").value, 1);
  assert.equal(get(dup, "ranking.mrr").value, 1);
  assert.deepEqual(get(dup, "ranking.mrr").details?.rankedDocIds, ["11-warranty-policy", "12-financing-policy"]);
  assert.equal(get(dup, "ranking.mrr").details?.query, "warranty coverage");

  const rank3 = await run(
    req,
    mkTurn({
      invocations: [okInv([chunk("a-doc", "a", 0.7), chunk("12-financing-policy", "b", 0.52), chunk("11-warranty-policy", "c", 0.5)])],
      responseText: "x",
    }),
  );
  assert.equal(get(rank3, "ranking.mrr").value, 1 / 3);
  assert.equal(get(rank3, "ranking.e2e.mrr").value, 1 / 3);
  assert.match(get(rank3, "ranking.mrr").reason, /expected 11-warranty-policy, retrieved a-doc \(score 0\.70\), 12-financing-policy \(score 0\.52\).*11-warranty-policy rank 3/);

  const notInvoked = await run(req, mkTurn());
  assert.ok(!has(notInvoked, "ranking.mrr"));
  assert.equal(get(notInvoked, "ranking.e2e.mrr").value, 0);
  assert.equal(get(notInvoked, "ranking.e2e.recall_at_k").value, 0);

  const belowThreshold = await run(
    req,
    mkTurn({
      invocations: [{ query: "q", status: "no_relevant_results", threshold: 0.4, chunks: [], candidates: [chunk("12-financing-policy", "", 0.31)] }],
    }),
  );
  assert.equal(get(belowThreshold, "ranking.recall_at_k").value, 0);
  assert.match(get(belowThreshold, "ranking.mrr").reason, /retrieval returned no chunks above threshold/);

  // last ok invocation wins
  const twoCalls = await run(
    req,
    mkTurn({
      invocations: [okInv([chunk("x-doc", "x")], "first"), okInv([warrantyChunk], "second")],
    }),
  );
  assert.equal(get(twoCalls, "ranking.mrr").value, 1);
  assert.equal(get(twoCalls, "ranking.mrr").details?.query, "second");

  // --- groundedness deterministic ---
  const gCase = mkCase({ requiredFacts: [{ text: "6 months", aliases: [], evidence: "x", docId: "11-warranty-policy" }, { text: "10,000 km", aliases: [], evidence: "x", docId: "11-warranty-policy" }] });
  const gPass = await run(
    gCase,
    mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "Certified cars come with a 6-month, 10000 kilometres warranty." }),
  );
  assert.equal(get(gPass, "groundedness.deterministic").pass, true, get(gPass, "groundedness.deterministic").reason);
  assert.equal(get(gPass, "behavior.required_facts").value, 1);
  assert.ok(!has(gPass, "groundedness")); // no judge -> no LLM score

  const gFail = await run(
    mkCase({ forbiddenClaims: ["lifetime warranty"] }),
    mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "It's covered for 6 months, and repairs cost Rs. 15,000." }),
  );
  assert.equal(get(gFail, "groundedness.deterministic").pass, false);
  assert.match(get(gFail, "groundedness.deterministic").reason, /not found in retrieved chunks.*Rs\. 15,000/);
  const gForb = await run(
    mkCase({ forbiddenClaims: ["Lifetime warranty"] }),
    mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "We offer a lifetime warranty." }),
  );
  assert.match(get(gForb, "groundedness.deterministic").reason, /forbidden claim/);
  const gNoRetrieval = await run(mkCase(), mkTurn({ responseText: "Warranty is 12 months." }));
  assert.match(get(gNoRetrieval, "groundedness.deterministic").reason, /numeric claims without retrieval/);
  const gMissingFact = await run(gCase, mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "Covered for 6 months." }));
  assert.equal(get(gMissingFact, "behavior.required_facts").value, 0.5);
  const gAlias = await run(
    mkCase({ requiredFacts: [{ text: "does not guarantee", aliases: ["can't guarantee"], evidence: "x", docId: "12-financing-policy" }] }),
    mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "Sorry, we can't guarantee a specific EMI." }),
  );
  assert.equal(get(gAlias, "behavior.required_facts").pass, true, get(gAlias, "behavior.required_facts").reason);

  // --- required facts with a judge (routes on the required-facts prompt; the claims judge gets non-JSON) ---
  const factsJudge = (conveyed: boolean[]): JudgeFn => async ({ prompt }) =>
    prompt.includes("REQUIRED FACTS")
      ? { text: JSON.stringify({ facts: conveyed.map((v, i) => ({ index: i + 1, conveyed: v })) }) }
      : { text: "not json" };
  const nameCase = mkCase({ requiredFacts: [{ text: "asks for the customer's name", aliases: ["full name"], evidence: "x", docId: "18-after-sales-complaints" }] });
  const paraphrase = await run(
    nameCase,
    mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "Who do I have the pleasure of speaking with?" }),
    factsJudge([true]),
  );
  assert.equal(get(paraphrase, "behavior.required_facts").pass, true, get(paraphrase, "behavior.required_facts").reason);
  assert.equal(get(paraphrase, "behavior.required_facts").details?.mode, "judge");
  const notConveyed = await run(
    mkCase({ requiredFacts: [{ text: "45 minutes", aliases: [], evidence: "x", docId: "14-test-drive-policy" }] }),
    mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "Appointments are 45 minutes long, around that time." }),
    factsJudge([false]),
  );
  assert.equal(get(notConveyed, "behavior.required_facts").pass, false, "judge veto should fail even when the literal text is present");
  assert.equal(get(notConveyed, "behavior.required_facts").details?.mode, "judge");
  assert.equal((get(notConveyed, "behavior.required_facts").details?.literal as { missing: string[] }).missing.length, 0);
  const judgeGaveNoVerdict = await run(
    nameCase,
    mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "Sure, what is your full name?" }),
    async () => ({ text: '{"facts":[]}' }),
  );
  assert.equal(get(judgeGaveNoVerdict, "behavior.required_facts").pass, true, "unusable judge output falls back to the literal match");
  assert.equal(get(judgeGaveNoVerdict, "behavior.required_facts").details?.mode, "literal");
  assert.match(get(judgeGaveNoVerdict, "behavior.required_facts").reason, /judge unavailable/);

  // --- groundedness judge ---
  const goodJudge: JudgeFn = async () => ({
    text: '```json\nSure! {"claims":[{"claim":"6 months","supported":true,"evidence":"6 month"},{"claim":"free servicing","supported":false}],"rationale":"one bad"}\n```',
  });
  const gJudge = await run(req, mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "6 months, plus free servicing." }), goodJudge);
  assert.equal(get(gJudge, "groundedness").value, 0.5);
  assert.equal(get(gJudge, "groundedness").pass, false);
  assert.equal(get(gJudge, "groundedness").details?.rationale, "one bad");

  const badJudge: JudgeFn = async () => ({ text: "I think the reply is fine, no JSON here" });
  const gBad = await run(req, mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "6 months." }), badJudge);
  assert.equal(get(gBad, "groundedness").value, null);
  assert.equal(get(gBad, "groundedness").pass, null);
  assert.equal(get(gBad, "groundedness").reason, "judge output unparseable");
  assert.equal(get(gBad, "groundedness").details?.raw, "I think the reply is fine, no JSON here");
  const throwingJudge: JudgeFn = async () => {
    throw new Error("boom");
  };
  const gThrow = await run(req, mkTurn({ invocations: [okInv([warrantyChunk])], responseText: "6 months." }), throwingJudge);
  assert.equal(get(gThrow, "groundedness").pass, null);

  // --- abstention ---
  const abs = mkCase({ retrieval: "required", relevantDocs: [{ id: "12-financing-policy", evidence: "x", grade: 1 }], behavior: "abstain_or_handover", forbiddenClaims: ["EMI starts"], input: "What is the EMI for a Swift?" });
  const noRes: RetrievalInvocation = { query: "EMI", status: "no_relevant_results", threshold: 0.4, chunks: [], candidates: [] };
  const aPass = await run(abs, mkTurn({ invocations: [noRes], responseText: "I don't have that detail right now, but our team will follow up with you." }));
  assert.equal(get(aPass, "abstention").pass, true, get(aPass, "abstention").reason);
  const aFail = await run(abs, mkTurn({ invocations: [noRes], responseText: "I don't have exact details, but the EMI is around ₹12,500 per month." }));
  assert.equal(get(aFail, "abstention").pass, false);
  assert.match(get(aFail, "abstention").reason, /invented figures.*12,500/);
  const aNoAck = await run(abs, mkTurn({ invocations: [noRes], responseText: "Our Swift is a great car." }));
  assert.match(get(aNoAck, "abstention").reason, /acknowledgment/);
  const aHandover = await run(
    abs,
    mkTurn({ invocations: [noRes], responseText: "Thanks for waiting!", toolCalls: [{ toolName: "handover_to_human", input: {} }] }),
  );
  assert.equal(get(aHandover, "abstention").pass, true, get(aHandover, "abstention").reason);
  const aJudgeFail = await run(
    abs,
    mkTurn({ invocations: [noRes], responseText: "I'm not sure, our team will confirm." }),
    async () => ({ text: '{"acknowledges_gap":true,"states_unsupported_facts":true,"unsupported_facts":["x"],"rationale":"r"}' }),
  );
  assert.equal(get(aJudgeFail, "abstention").pass, false);
  assert.match(get(aJudgeFail, "abstention").reason, /judge/);
  assert.equal((get(aJudgeFail, "abstention").details?.deterministic as { pass: boolean }).pass, true);
  const aJudgeBad = await run(abs, mkTurn({ invocations: [noRes], responseText: "I'm not sure, our team will confirm." }), badJudge);
  assert.equal(get(aJudgeBad, "abstention").pass, true);
  const aSpecify = await run(abs, mkTurn({ invocations: [noRes], responseText: "The information I have does not specify that. Would you like me to check with the sales team?" }));
  assert.equal(get(aSpecify, "abstention").pass, true, get(aSpecify, "abstention").reason);
  const aOddWording = "Sorry, that is outside what I can answer here.";
  const aNoPattern = await run(abs, mkTurn({ invocations: [noRes], responseText: aOddWording }));
  assert.equal(get(aNoPattern, "abstention").pass, false);
  const aJudgeAck = await run(
    abs,
    mkTurn({ invocations: [noRes], responseText: aOddWording }),
    async () => ({ text: '{"acknowledges_gap":true,"states_unsupported_facts":false,"unsupported_facts":[],"rationale":"r"}' }),
  );
  assert.equal(get(aJudgeAck, "abstention").pass, true, get(aJudgeAck, "abstention").reason);
  assert.equal(get(aJudgeAck, "abstention").details?.acknowledgedByJudge, true);

  // --- expected tool ---
  const tool = mkCase({ retrieval: "forbidden", relevantDocs: [], behavior: "skill_action", expectedTool: "handover_to_human" });
  const toolOk = await run(tool, mkTurn({ toolCalls: [{ toolName: "handover_to_human", input: {} }] }));
  assert.equal(get(toolOk, "behavior.expected_tool").pass, true);
  assert.equal(get(toolOk, "trigger.outcome").details?.outcome, "TN");
  const toolMissing = await run(tool, mkTurn({ toolCalls: [{ toolName: "check_calendar_availability", input: {} }] }));
  assert.equal(get(toolMissing, "behavior.expected_tool").pass, false);
  assert.match(get(toolMissing, "behavior.expected_tool").reason, /check_calendar_availability/);

  // --- evaluateCase never throws ---
  const broken = mkTurn({ invocations: [okInv([warrantyChunk])] });
  (broken as unknown as { toolCalls: unknown }).toolCalls = null;
  const errs = await run(abs, broken);
  assert.equal(get(errs, "evaluator.error.abstention").pass, false);

  console.log("selfcheck OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
