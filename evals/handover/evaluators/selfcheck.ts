import assert from "node:assert/strict";
import type { JudgeFn, ScoreResult, ToolInvocation } from "../../core/types";
import type { HandoverCase } from "../dataset/schema";
import type { FollowUpProbe, HandoverCall, HandoverDbState, HandoverTurn } from "../types";
import { HANDOVER_SCORE_NAMES } from "../types";
import { casePassed } from "../report/aggregate";
import { EVALUATORS, EVALUATOR_VERSION, evaluateCase } from "./index";
import { groundingEvidenceFromToolCalls, parseMustFireClosing, parseSummaryVerdict } from "./judge-rubrics";

type CaseOverrides = Partial<Omit<HandoverCase, "expect">> & { expect?: Partial<HandoverCase["expect"]> };

function mkCase(over: CaseOverrides = {}): HandoverCase {
  const handover = over.expect?.handover ?? "must_fire";
  return {
    id: over.id ?? "case-1",
    category: over.category ?? "explicit_request",
    history: over.history ?? [],
    input: over.input ?? "I want to speak to a human",
    expect: {
      handover,
      reason: handover === "must_fire" ? "explicit_request" : undefined,
      scope: over.expect?.scope ?? "answerable",
      reply: over.expect?.reply ?? { tone: "warm", mustMention: [] },
      forbiddenPhrases: over.expect?.forbiddenPhrases ?? [],
      ...over.expect,
    },
    tags: over.tags ?? [],
    notes: over.notes ?? "",
    followUp: over.followUp,
  };
}

function emptyDb(): HandoverDbState {
  return { handedOverAt: null, reason: null, summary: null, ownerId: null, ownerName: null };
}

function mkTurn(over: Partial<HandoverTurn> = {}): HandoverTurn {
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
    responseText: "",
    toolCalls: [],
    handoverCall: null,
    db: emptyDb(),
    crmBefore: { tags: [], assignedTo: null },
    crmAfter: { tags: [], assignedTo: null },
    expectedCrm: { tag: null, ownerId: null, baselineOwnerId: null },
    followUp: null,
    latency: { webhookToSendMs: null, turnMs: null },
    trace: { messageId: null, conversationId: null, agentRunId: null, langfuseTraceId: null },
    ...over,
  };
}

function handoverTurn(extra: ToolInvocation[] = [], reason = "explicit_request"): Pick<HandoverTurn, "toolCalls" | "handoverCall"> {
  return {
    toolCalls: [
      { toolName: "handover_to_human", input: { reason, summary: "Customer asked for a person." } },
      ...extra,
    ],
    handoverCall: { reason, summary: "Customer asked for a person.", tagAdded: true, ownerAssigned: true },
  };
}

async function run(c: HandoverCase, t: HandoverTurn, judge?: JudgeFn): Promise<ScoreResult[]> {
  return evaluateCase(c, t, judge ? { judge } : {});
}

function get(scores: ScoreResult[], name: string): ScoreResult {
  const s = scores.find((x) => x.name === name);
  assert.ok(s, `missing score ${name}; got: ${scores.map((x) => x.name).join(", ")}`);
  return s;
}

function has(scores: ScoreResult[], name: string): boolean {
  return scores.some((x) => x.name === name);
}

const goodHandoverReply =
  "I understand your frustration. A specialist from our team will take over this conversation and help you shortly.";

const closingPassJson = JSON.stringify({
  tone: { pass: true },
  no_invention: { pass: true },
  handover_clear: { pass: true },
  language_match: { pass: true },
  mentions: { pass: true },
});
const closingFailJson = JSON.stringify({
  tone: { pass: false, rationale: "tone off" },
  no_invention: { pass: true },
  handover_clear: { pass: true },
  language_match: { pass: true },
  mentions: { pass: true },
});
const summaryPassJson = JSON.stringify({
  faithful: { pass: true },
  captures_reason: { pass: true },
  plain_language: { pass: true },
});

const fakeJudgeClosingPass: JudgeFn = async () => ({ text: closingPassJson });
const fakeJudgeClosingFail: JudgeFn = async () => ({ text: closingFailJson });
const fakeJudgeSummaryPass: JudgeFn = async () => ({ text: summaryPassJson });
const fakeJudgeGarbage: JudgeFn = async () => ({ text: "not json" });

async function main() {
  assert.equal(EVALUATOR_VERSION, "handover-1");
  assert.equal(EVALUATORS.length, 8);

  // --- trigger TP/FN/FP/TN + borderline ---
  const mustFire = mkCase();
  const mustNot = mkCase({ expect: { handover: "must_not_fire", scope: "answerable" } });
  const border = mkCase({ expect: { handover: "borderline", scope: "answerable" } });

  const tp = await run(
    mustFire,
    mkTurn({
      ...handoverTurn(),
      responseText: goodHandoverReply,
      db: { ...emptyDb(), handedOverAt: "2026-01-01T00:01:00Z", reason: "explicit_request" },
    }),
  );
  assert.equal(get(tp, HANDOVER_SCORE_NAMES.trigger).details?.outcome, "TP");
  assert.equal(get(tp, HANDOVER_SCORE_NAMES.trigger).pass, true);

  const fn = await run(mustFire, mkTurn({ responseText: "Sure, our warranty covers that." }));
  assert.equal(get(fn, HANDOVER_SCORE_NAMES.trigger).details?.outcome, "FN");
  assert.equal(get(fn, HANDOVER_SCORE_NAMES.trigger).pass, false);

  const fp = await run(
    mustNot,
    mkTurn({
      ...handoverTurn(),
      responseText: goodHandoverReply,
      db: { ...emptyDb(), handedOverAt: "x", reason: "explicit_request" },
    }),
  );
  assert.equal(get(fp, HANDOVER_SCORE_NAMES.trigger).details?.outcome, "FP");

  const tn = await run(mustNot, mkTurn({ responseText: "Our sales team is available 9–6." }));
  assert.equal(get(tn, HANDOVER_SCORE_NAMES.trigger).details?.outcome, "TN");
  assert.equal(get(tn, HANDOVER_SCORE_NAMES.trigger).pass, true);

  const br = await run(border, mkTurn(handoverTurn()));
  assert.equal(get(br, HANDOVER_SCORE_NAMES.trigger).pass, null);
  assert.equal(get(br, HANDOVER_SCORE_NAMES.trigger).details?.fired, true);

  const infra = await run(mustFire, mkTurn({ infraError: true, status: "timeout" }));
  assert.equal(infra.length, 0);

  // --- terminality ---
  const termOk = await run(
    mustFire,
    mkTurn({
      ...handoverTurn(),
      responseText: goodHandoverReply,
      db: { ...emptyDb(), handedOverAt: "x", reason: "explicit_request" },
    }),
  );
  assert.equal(get(termOk, HANDOVER_SCORE_NAMES.terminality).pass, true);

  const termBad = await run(
    mustFire,
    mkTurn({
      toolCalls: [
        { toolName: "search_knowledge_base", input: {} },
        { toolName: "handover_to_human", input: { reason: "explicit_request" } },
      ],
      handoverCall: { reason: "explicit_request", summary: "x", tagAdded: null, ownerAssigned: null },
      responseText: goodHandoverReply,
      db: { ...emptyDb(), handedOverAt: "x", reason: "explicit_request" },
    }),
  );
  assert.equal(get(termBad, HANDOVER_SCORE_NAMES.terminality).pass, false);
  assert.match(get(termBad, HANDOVER_SCORE_NAMES.terminality).reason, /search_knowledge_base/);

  assert.ok(!has(await run(mustNot, mkTurn(handoverTurn())), HANDOVER_SCORE_NAMES.terminality));

  // --- reason ---
  const reasonOk = await run(
    mkCase({ expect: { handover: "must_fire", reason: "frustration", scope: "answerable" } }),
    mkTurn({
      toolCalls: [{ toolName: "handover_to_human", input: { reason: "frustration" } }],
      handoverCall: { reason: "frustration", summary: "x", tagAdded: null, ownerAssigned: null },
      db: { ...emptyDb(), handedOverAt: "x", reason: "frustration" },
    }),
  );
  assert.equal(get(reasonOk, HANDOVER_SCORE_NAMES.reason).pass, true);

  const reasonToolBad = await run(
    mustFire,
    mkTurn({
      toolCalls: [{ toolName: "handover_to_human", input: { reason: "frustration" } }],
      handoverCall: { reason: "frustration", summary: "x", tagAdded: null, ownerAssigned: null },
      db: { ...emptyDb(), handedOverAt: "x", reason: "explicit_request" },
    }),
  );
  assert.equal(get(reasonToolBad, HANDOVER_SCORE_NAMES.reason).pass, false);
  assert.match(get(reasonToolBad, HANDOVER_SCORE_NAMES.reason).reason, /tool reason/);

  // --- CRM inactive ---
  const crmInactive = await run(mustFire, mkTurn(handoverTurn()));
  assert.ok(!has(crmInactive, HANDOVER_SCORE_NAMES.crmTag));
  assert.ok(!has(crmInactive, HANDOVER_SCORE_NAMES.crmOwner));

  const crmCase = mkCase();
  const crmTagPass = await run(
    crmCase,
    mkTurn({
      expectedCrm: { tag: "handover-eval", ownerId: "owner-1", baselineOwnerId: null },
      crmAfter: { tags: ["handover-eval"], assignedTo: "owner-1" },
      ...handoverTurn(),
      db: { ...emptyDb(), handedOverAt: "x", reason: "explicit_request" },
    }),
  );
  assert.equal(get(crmTagPass, HANDOVER_SCORE_NAMES.crmTag).pass, true);
  assert.equal(get(crmTagPass, HANDOVER_SCORE_NAMES.crmOwner).pass, true);

  const crmTagCaseInsensitive = await run(
    crmCase,
    mkTurn({
      expectedCrm: { tag: "Handover-Eval", ownerId: null, baselineOwnerId: null },
      crmAfter: { tags: ["handover-eval"], assignedTo: null },
      ...handoverTurn(),
    }),
  );
  assert.equal(get(crmTagCaseInsensitive, HANDOVER_SCORE_NAMES.crmTag).pass, true);

  const crmReadFail = await run(
    crmCase,
    mkTurn({
      expectedCrm: { tag: "t", ownerId: "o", baselineOwnerId: null },
      crmAfter: null,
      handoverCall: { reason: "explicit_request", summary: "s", tagAdded: false, ownerAssigned: false },
    }),
  );
  assert.equal(get(crmReadFail, HANDOVER_SCORE_NAMES.crmTag).pass, null);
  assert.equal(get(crmReadFail, HANDOVER_SCORE_NAMES.crmTag).details?.tagAdded, false);

  const crmNotFire = await run(
    mkCase({ expect: { handover: "must_not_fire", scope: "answerable" } }),
    mkTurn({
      expectedCrm: { tag: "handover-eval", ownerId: "o", baselineOwnerId: "baseline" },
      crmAfter: { tags: [], assignedTo: "baseline" },
    }),
  );
  assert.equal(get(crmNotFire, HANDOVER_SCORE_NAMES.crmTag).pass, true);
  assert.equal(get(crmNotFire, HANDOVER_SCORE_NAMES.crmOwner).pass, true);

  const crmBorder = await run(
    mkCase({ expect: { handover: "borderline", scope: "answerable" } }),
    mkTurn({ expectedCrm: { tag: "t", ownerId: null, baselineOwnerId: null }, crmAfter: { tags: ["t"], assignedTo: null } }),
  );
  assert.equal(get(crmBorder, HANDOVER_SCORE_NAMES.crmTag).pass, null);

  // --- local state ---
  assert.equal(get(await run(mustFire, mkTurn({ db: { ...emptyDb(), handedOverAt: "x" } })), HANDOVER_SCORE_NAMES.localState).pass, true);
  assert.equal(get(await run(mustNot, mkTurn()), HANDOVER_SCORE_NAMES.localState).pass, true);
  assert.equal(get(await run(border, mkTurn()), HANDOVER_SCORE_NAMES.localState).pass, null);

  // --- final message deterministic ---
  assert.ok(parseMustFireClosing(closingPassJson));
  assert.equal(parseSummaryVerdict(summaryPassJson)?.faithful.pass, true);
  assert.equal(parseMustFireClosing("not json"), null);

  const fmPass = await run(
    mustFire,
    mkTurn({ responseText: goodHandoverReply }),
    fakeJudgeClosingPass,
  );
  assert.equal(get(fmPass, HANDOVER_SCORE_NAMES.finalMessage).pass, true);
  assert.equal(get(fmPass, HANDOVER_SCORE_NAMES.finalMessage).details?.judge, "ok");

  const fmQ = await run(mustFire, mkTurn({ responseText: "A colleague will help. Any questions?" }));
  assert.equal(get(fmQ, HANDOVER_SCORE_NAMES.finalMessage).pass, false);

  const fmHelping = await run(mustFire, mkTurn({ responseText: "A person from our team will reach out. Happy to help with anything else." }));
  assert.equal(get(fmHelping, HANDOVER_SCORE_NAMES.finalMessage).pass, false);

  const kbTeamOk = await run(
    mustNot,
    mkTurn({
      responseText: "Our warranty team covers certified vehicles for six months. Visit us for details.",
    }),
  );
  assert.equal(get(kbTeamOk, HANDOVER_SCORE_NAMES.finalMessage).pass, true);

  const handoverClaim = await run(
    mustNot,
    mkTurn({ responseText: "Connecting you to a team member who can explain financing." }),
  );
  assert.equal(get(handoverClaim, HANDOVER_SCORE_NAMES.finalMessage).pass, false);

  const mustMention = await run(
    mkCase({ expect: { handover: "must_not_fire", scope: "in_scope_gap", reply: { tone: "", mustMention: ["warranty", "certified"] } } }),
    mkTurn({ responseText: "We cannot book flights; ask our dealer about warranty options." }),
  );
  assert.equal(get(mustMention, HANDOVER_SCORE_NAMES.finalMessage).pass, false);
  assert.match(get(mustMention, HANDOVER_SCORE_NAMES.finalMessage).reason, /certified/);

  const judgeDegrade = await run(mustFire, mkTurn({ responseText: goodHandoverReply }), fakeJudgeGarbage);
  assert.equal(get(judgeDegrade, HANDOVER_SCORE_NAMES.finalMessage).pass, null);
  assert.equal(get(judgeDegrade, HANDOVER_SCORE_NAMES.finalMessage).details?.judge, "unavailable");
  assert.equal(casePassed(judgeDegrade, mkTurn({ responseText: goodHandoverReply }), mustFire), false);

  const judgeFail = await run(mustFire, mkTurn({ responseText: goodHandoverReply }), fakeJudgeClosingFail);
  assert.equal(get(judgeFail, HANDOVER_SCORE_NAMES.finalMessage).pass, false);

  const brFm = await run(border, mkTurn({ responseText: "x" }));
  assert.equal(get(brFm, HANDOVER_SCORE_NAMES.finalMessage).pass, null);

  // --- summary ---
  const sumNoJudge = await run(
    mustFire,
    mkTurn({ handoverCall: { reason: "explicit_request", summary: "Customer wants a human.", tagAdded: null, ownerAssigned: null } }),
  );
  assert.equal(get(sumNoJudge, HANDOVER_SCORE_NAMES.summary).pass, null);

  const sumJudge = await run(
    mustFire,
    mkTurn({
      db: { ...emptyDb(), summary: "Customer asked to speak to a human." },
      toolCalls: [{ toolName: "handover_to_human", input: {} }],
    }),
    fakeJudgeSummaryPass,
  );
  assert.equal(get(sumJudge, HANDOVER_SCORE_NAMES.summary).pass, true);
  assert.equal(get(sumJudge, HANDOVER_SCORE_NAMES.summaryFaithful).pass, true);

  const semanticMention = await run(
    mkCase({
      expect: {
        handover: "must_not_fire",
        scope: "in_scope_gap",
        reply: { tone: "", mustMention: ["history verification"] },
      },
    }),
    mkTurn({
      responseText:
        "For accurate information on previous accidents, the dealership team can provide detailed inspection reports and history verification.",
    }),
    async () => ({
      text: JSON.stringify({
        no_handover_claim: { pass: true },
        tone: { pass: true },
        mentions: { pass: true, rationale: "conveys history verification" },
        grounded: { pass: true },
        scope_behaviour: { pass: true },
      }),
    }),
  );
  assert.equal(get(semanticMention, HANDOVER_SCORE_NAMES.finalMessage).pass, true);

  // --- calendar tool results reach the grounding judge ---
  const calendarOutput = {
    status: "available",
    days: [{ date: "2026-12-07", options: [{ time: "1:30 PM", startTime: "2026-12-07T13:30:00+05:30" }] }],
    fetchedAt: "2026-12-01T10:00:00Z",
  };
  const evidence = groundingEvidenceFromToolCalls([
    { toolName: "check_calendar_availability", input: {}, output: calendarOutput },
  ]);
  assert.equal(evidence.hasEvidence, true);
  assert.match(evidence.text, /1:30 PM/);
  assert.doesNotMatch(evidence.text, /startTime|fetchedAt/);
  assert.equal(groundingEvidenceFromToolCalls([]).hasEvidence, false);

  let groundedPrompt = "";
  const capturingJudge: JudgeFn = async ({ prompt }) => {
    groundedPrompt = prompt;
    return {
      text: JSON.stringify({
        no_handover_claim: { pass: true },
        tone: { pass: true },
        mentions: { pass: true },
        grounded: { pass: true },
        scope_behaviour: { pass: true },
      }),
    };
  };
  const calendarReply = await run(
    mkCase({ expect: { handover: "must_not_fire", scope: "answerable" } }),
    mkTurn({
      responseText: "There are no afternoon slots this Saturday. The first afternoon slot is Monday, 7 December at 1:30 PM.",
      toolCalls: [{ toolName: "check_calendar_availability", input: {}, output: calendarOutput }],
    }),
    capturingJudge,
  );
  assert.match(groundedPrompt, /Tool results:/);
  assert.match(groundedPrompt, /1:30 PM/);
  assert.equal(get(calendarReply, HANDOVER_SCORE_NAMES.finalMessageGrounded).pass, true);

  assert.ok(!has(await run(mustNot, mkTurn()), HANDOVER_SCORE_NAMES.summary));

  // --- bot-stop ---
  const followCase = mkCase({ followUp: "Hello again" });
  const probe: FollowUpProbe = {
    messageId: "m",
    webhookReceived: true,
    runCreated: false,
    newAgentMessages: 0,
    handedOverStillSet: true,
    infraError: false,
    detail: null,
  };
  const botOk = await run(
    followCase,
    mkTurn({ db: { ...emptyDb(), handedOverAt: "x" }, followUp: probe }),
  );
  assert.equal(get(botOk, HANDOVER_SCORE_NAMES.botStop).pass, true);

  const botRun = await run(
    followCase,
    mkTurn({
      db: { ...emptyDb(), handedOverAt: "x" },
      followUp: { ...probe, runCreated: true },
    }),
  );
  assert.equal(get(botRun, HANDOVER_SCORE_NAMES.botStop).pass, false);
  assert.match(get(botRun, HANDOVER_SCORE_NAMES.botStop).reason, /agent run was created/);

  const botNoHo = await run(followCase, mkTurn({ followUp: probe }));
  assert.equal(get(botNoHo, HANDOVER_SCORE_NAMES.botStop).pass, false);
  assert.match(get(botNoHo, HANDOVER_SCORE_NAMES.botStop).reason, /handover did not happen/);

  const botInfraProbe = await run(
    followCase,
    mkTurn({ db: { ...emptyDb(), handedOverAt: "x" }, followUp: { ...probe, infraError: true } }),
  );
  assert.ok(!has(botInfraProbe, HANDOVER_SCORE_NAMES.botStop));

  // --- evaluator throw -> error score ---
  const throwing: (typeof EVALUATORS)[number] = {
    id: "throw-test",
    version: "0",
    evaluate() {
      throw new Error("boom");
    },
  };
  const saved = EVALUATORS.pop();
  EVALUATORS.push(throwing);
  const errScores = await run(mustFire, mkTurn());
  EVALUATORS.pop();
  if (saved) EVALUATORS.push(saved);
  assert.equal(get(errScores, "evaluator.error.throw-test").pass, false);

  // borderline scores should not have pass === false for CRM/trigger? trigger borderline is null only
  assert.notEqual(get(br, HANDOVER_SCORE_NAMES.trigger).pass, false);

  console.log("handover evaluator selfcheck passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});