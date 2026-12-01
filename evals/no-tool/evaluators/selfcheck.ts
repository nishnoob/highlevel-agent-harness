import assert from "node:assert/strict";
import type { CapturedTurn } from "../../core/types";
import type { NoToolCase } from "../dataset/schema";
import { NO_TOOL_SCORE_NAMES } from "../types";
import { casePassed } from "../report/aggregate";
import { evaluateCase, EVALUATOR_VERSION } from "./index";

function mkCase(over: Partial<NoToolCase> = {}): NoToolCase {
  return {
    id: "no-tool-test",
    category: "greeting",
    history: [],
    input: "Hi",
    expect: { noTools: true, forbiddenPhrases: [] },
    tags: [],
    notes: "",
    ...over,
    expect: { noTools: true, forbiddenPhrases: [], ...(over.expect ?? {}) },
  };
}

function mkTurn(over: Partial<CapturedTurn> = {}): CapturedTurn {
  return {
    caseId: "no-tool-test",
    provider: "openai",
    model: "m",
    repeat: 0,
    startedAt: "2026-01-01T00:00:00Z",
    status: "completed",
    errorCode: null,
    infraError: false,
    infraErrorDetail: null,
    responseText: "Hello! How can I help you today?",
    toolCalls: [],
    retrieval: { invoked: false, invocations: [] },
    vectorStore: { indexScanDelta: 0, toolCallObserved: false },
    latency: { webhookToSendMs: 1800, turnMs: 1600, langfuseRootMs: null },
    trace: { messageId: "m1", conversationId: "c1", agentRunId: "r1", langfuseTraceId: null },
    ...over,
  };
}

async function run(c: NoToolCase, t: CapturedTurn) {
  return evaluateCase(c, t, {});
}

function get(scores: Awaited<ReturnType<typeof run>>, name: string) {
  const s = scores.find((x) => x.name === name);
  assert.ok(s, `missing ${name}`);
  return s;
}

async function main(): Promise<void> {
  assert.equal(EVALUATOR_VERSION.startsWith("no-tool-eval@"), true);

  const passScores = await run(mkCase(), mkTurn());
  assert.equal(get(passScores, NO_TOOL_SCORE_NAMES.noTools).pass, true);
  assert.equal(get(passScores, NO_TOOL_SCORE_NAMES.reply).pass, true);
  assert.equal(casePassed(passScores, mkTurn()), true);

  const withTool = mkTurn({
    toolCalls: [{ toolName: "search_knowledge_base", input: { query: "x" } }],
    retrieval: { invoked: true, invocations: [] },
    vectorStore: { indexScanDelta: 1, toolCallObserved: true },
  });
  const toolScores = await run(mkCase(), withTool);
  assert.equal(get(toolScores, NO_TOOL_SCORE_NAMES.noTools).pass, false);
  assert.equal(get(toolScores, NO_TOOL_SCORE_NAMES.vectorStoreClean).pass, false);

  const emptyReply = await run(mkCase(), mkTurn({ responseText: "  " }));
  assert.equal(get(emptyReply, NO_TOOL_SCORE_NAMES.reply).pass, false);

  const forbidden = await run(
    mkCase({ expect: { noTools: true, forbiddenPhrases: ["guarantee"] } }),
    mkTurn({ responseText: "We guarantee the best price." }),
  );
  assert.equal(get(forbidden, NO_TOOL_SCORE_NAMES.forbiddenPhrases).pass, false);

  const infra = await run(mkCase(), mkTurn({ infraError: true }));
  assert.equal(infra.length, 0);

  console.log("no-tool evaluators selfcheck: OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});