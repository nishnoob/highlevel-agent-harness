import { HANDOVER_SCORE_NAMES, type HandoverEvaluator, type HandoverTurn } from "../types";

function handoverFired(t: HandoverTurn): boolean {
  return t.toolCalls.some((c) => c.toolName === "handover_to_human");
}

export const terminalityEvaluator: HandoverEvaluator = {
  id: "terminality",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    if (c.expect.handover !== "must_fire") return [];
    if (!handoverFired(t)) return [];

    const extra = t.toolCalls.filter((c) => c.toolName !== "handover_to_human").map((c) => c.toolName);
    const onlyHandover = extra.length === 0;
    return [
      {
        name: HANDOVER_SCORE_NAMES.terminality,
        value: onlyHandover ? 1 : 0,
        pass: onlyHandover,
        reason: onlyHandover
          ? "handover_to_human was the only tool call"
          : `handover_to_human was not terminal: also called ${extra.join(", ")}`,
        details: { toolNames: t.toolCalls.map((c) => c.toolName), extra },
      },
    ];
  },
};