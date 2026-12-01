import type { ScoreResult } from "../../core/types";
import { BOOKING_SCORE_NAMES, type BookingEvaluator, type BookingTurn } from "../types";
import type { BookingCase } from "../dataset/schema";
import {
  allBookingCriteriaPass,
  judgeBookingCase,
  type BookingCriterionId,
} from "./judge-rubrics";

function subScoreName(id: BookingCriterionId): string {
  return `booking.judge.${id}`;
}

export const judgeEvaluator: BookingEvaluator = {
  id: "judge",
  version: "booking-1",
  async evaluate(c, t, ctx) {
    if (!ctx.judge) {
      return [
        {
          name: BOOKING_SCORE_NAMES.judge,
          value: null,
          pass: null,
          reason: "judge disabled (--no-judge)",
          details: { judge: "disabled" },
        },
      ];
    }

    const { verdict, raw, attempts, criteria } = await judgeBookingCase(c, t, ctx.judge);
    const scores: ScoreResult[] = [];

    if (!verdict) {
      scores.push({
        name: BOOKING_SCORE_NAMES.judge,
        value: null,
        pass: null,
        reason: "judge unavailable (unparseable response)",
        details: { judge: "unavailable", attempts, raw: raw.slice(0, 500) },
      });
      return scores;
    }

    const agg = allBookingCriteriaPass(verdict, criteria);
    scores.push({
      name: BOOKING_SCORE_NAMES.judge,
      value: agg.pass ? 1 : 0,
      pass: agg.pass,
      reason: agg.pass ? "all applicable judge criteria passed" : `failed: ${agg.failed.join(", ")}`,
      details: { criteria, attempts, failed: agg.failed },
    });

    for (const id of criteria) {
      const v = verdict[id];
      scores.push({
        name: subScoreName(id),
        value: v?.pass ? 1 : 0,
        pass: v?.pass ?? false,
        reason: v?.pass ? `${id} passed` : v?.rationale ?? `${id} missing or failed`,
        details: { rationale: v?.rationale, raw: raw.slice(0, 300) },
      });
    }

    return scores;
  },
};