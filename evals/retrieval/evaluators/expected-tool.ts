import { SCORE_NAMES, type Evaluator } from "../../core/types";

/**
 * `behavior.expected_tool`: for cases with `expect.expectedTool` (skill_only etc.), the tool must appear
 * among the turn's tool calls. Independent of the trigger checks (which only look at search_knowledge_base).
 */
export const expectedToolEvaluator: Evaluator = {
  id: "behavior",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    const expected = c.expect.expectedTool;
    if (!expected) return [];
    const called = t.toolCalls.map((x) => x.toolName);
    const pass = called.includes(expected);
    return [
      {
        name: SCORE_NAMES.expectedTool,
        value: pass ? 1 : 0,
        pass,
        reason: pass
          ? `agent called expected tool ${expected}`
          : `expected tool ${expected} was not called (tools called: ${called.length ? called.join(", ") : "none"})`,
        details: { expectedTool: expected, toolsCalled: called },
      },
    ];
  },
};
