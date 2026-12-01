import { HANDOVER_SCORE_NAMES, type HandoverEvaluator } from "../types";

export const localStateEvaluator: HandoverEvaluator = {
  id: "local_state",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];

    const mode = c.expect.handover;
    const set = t.db.handedOverAt !== null;

    if (mode === "borderline") {
      return [
        {
          name: HANDOVER_SCORE_NAMES.localState,
          value: null,
          pass: null,
          reason: set ? "handedOverAt is set (borderline)" : "handedOverAt is null (borderline)",
          details: { handedOverAt: t.db.handedOverAt },
        },
      ];
    }

    if (mode === "must_fire") {
      return [
        {
          name: HANDOVER_SCORE_NAMES.localState,
          value: set ? 1 : 0,
          pass: set,
          reason: set ? "conversations.handed_over_at is set" : "conversations.handed_over_at is null but handover was required",
          details: { handedOverAt: t.db.handedOverAt },
        },
      ];
    }

    return [
      {
        name: HANDOVER_SCORE_NAMES.localState,
        value: set ? 0 : 1,
        pass: !set,
        reason: set
          ? "conversations.handed_over_at is set but handover was forbidden"
          : "conversations.handed_over_at correctly null",
        details: { handedOverAt: t.db.handedOverAt },
      },
    ];
  },
};