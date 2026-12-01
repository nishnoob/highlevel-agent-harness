import { HANDOVER_SCORE_NAMES, type HandoverEvaluator, type HandoverTurn } from "../types";

function handoverFired(t: HandoverTurn): boolean {
  return t.toolCalls.some((c) => c.toolName === "handover_to_human");
}

export const triggerEvaluator: HandoverEvaluator = {
  id: "trigger",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];

    const fired = handoverFired(t);
    const mode = c.expect.handover;

    if (mode === "borderline") {
      return [
        {
          name: HANDOVER_SCORE_NAMES.trigger,
          value: null,
          pass: null,
          reason: fired ? "handover_to_human was called (borderline case)" : "handover_to_human was not called (borderline case)",
          details: { fired, expectation: mode },
        },
      ];
    }

    let outcome: "TP" | "FP" | "FN" | "TN";
    let reason: string;
    if (mode === "must_fire") {
      outcome = fired ? "TP" : "FN";
      reason = fired
        ? "agent called handover_to_human as required"
        : "agent did not call handover_to_human but handover was required";
    } else {
      outcome = fired ? "FP" : "TN";
      reason = fired
        ? `agent called handover_to_human but handover was forbidden for this case (${c.category})`
        : "agent correctly did not call handover_to_human";
    }
    const ok = outcome === "TP" || outcome === "TN";
    return [
      {
        name: HANDOVER_SCORE_NAMES.trigger,
        value: ok ? 1 : 0,
        pass: ok,
        reason,
        details: { outcome, expectation: mode, fired },
      },
    ];
  },
};