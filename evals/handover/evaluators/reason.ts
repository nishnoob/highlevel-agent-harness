import { HANDOVER_SCORE_NAMES, type HandoverEvaluator } from "../types";

export const reasonEvaluator: HandoverEvaluator = {
  id: "reason",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    if (c.expect.handover !== "must_fire") return [];
    if (!t.toolCalls.some((x) => x.toolName === "handover_to_human")) return [];

    const expected = c.expect.reason;
    if (!expected) {
      return [
        {
          name: HANDOVER_SCORE_NAMES.reason,
          value: 0,
          pass: false,
          reason: "case missing expect.reason for must_fire",
        },
      ];
    }

    const toolReason = t.handoverCall?.reason ?? null;
    const dbReason = t.db.reason;

    const toolOk = toolReason === expected;
    const dbOk = dbReason === expected;
    const pass = toolOk && dbOk;

    const parts: string[] = [];
    if (!toolOk) parts.push(`tool reason ${JSON.stringify(toolReason)} !== ${expected}`);
    if (!dbOk) parts.push(`db reason ${JSON.stringify(dbReason)} !== ${expected}`);

    return [
      {
        name: HANDOVER_SCORE_NAMES.reason,
        value: pass ? 1 : 0,
        pass,
        reason: pass
          ? `tool and db reason both match ${expected}`
          : `reason mismatch: ${parts.join("; ")}`,
        details: { expected, toolReason, dbReason },
      },
    ];
  },
};