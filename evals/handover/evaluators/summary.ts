import type { ScoreResult } from "../../core/types";
import { HANDOVER_SCORE_NAMES, type HandoverEvaluator } from "../types";
import { allCriteriaPass, HARD_SUMMARY, judgeHandoverSummary, SOFT_SUMMARY, verdictToDetails } from "./judge-rubrics";

const SUMMARY_MAX_CHARS = 300;

function summaryText(t: Parameters<HandoverEvaluator["evaluate"]>[1]): string | null {
  const fromDb = t.db.summary?.trim();
  if (fromDb) return fromDb;
  const fromTool = t.handoverCall?.summary?.trim();
  if (fromTool) return fromTool;
  return null;
}

export const summaryEvaluator: HandoverEvaluator = {
  id: "summary",
  version: "2.0.0",
  async evaluate(c, t, ctx) {
    if (t.infraError) return [];
    if (c.expect.handover !== "must_fire") return [];

    const text = summaryText(t);
    if (!text) {
      return [
        {
          name: HANDOVER_SCORE_NAMES.summary,
          value: null,
          pass: null,
          reason: "no handover summary text to grade",
        },
      ];
    }

    const results: ScoreResult[] = [];

    if (text.length > SUMMARY_MAX_CHARS) {
      results.push({
        name: HANDOVER_SCORE_NAMES.summary,
        value: 0,
        pass: false,
        reason: `summary exceeds ${SUMMARY_MAX_CHARS} characters (${text.length})`,
        details: { length: text.length },
      });
      return results;
    }

    if (!ctx.judge) {
      results.push({
        name: HANDOVER_SCORE_NAMES.summary,
        value: null,
        pass: null,
        reason: "judge unavailable; summary not scored",
        details: { length: text.length, preview: text.slice(0, 120), deterministicLengthOk: true },
      });
      return results;
    }

    try {
      const { verdict, raw, attempts } = await judgeHandoverSummary(c, text, c.expect.reason, ctx.judge);
      if (!verdict) {
        results.push({
          name: HANDOVER_SCORE_NAMES.summary,
          value: null,
          pass: null,
          reason: "judge unavailable after retry; summary not scored",
          details: { length: text.length, raw, judgeAttempts: attempts, judge: "unavailable" },
        });
        return results;
      }

      const agg = allCriteriaPass(verdict, HARD_SUMMARY, SOFT_SUMMARY);
      const pass = agg.pass;

      results.push({
        name: HANDOVER_SCORE_NAMES.summaryFaithful,
        value: verdict.faithful.pass ? 1 : 0,
        pass: verdict.faithful.pass,
        reason: verdict.faithful.pass
          ? "summary faithful to customer messages"
          : `summary not faithful: ${verdict.faithful.rationale ?? ""}`,
        details: { rationale: verdict.faithful.rationale },
      });

      results.push({
        name: HANDOVER_SCORE_NAMES.summary,
        value: pass ? 1 : 0,
        pass,
        reason: pass
          ? "summary judge pass"
          : `summary judge fail: ${agg.failed.join(", ")}`,
        details: {
          length: text.length,
          criteria: verdictToDetails(verdict),
          hardFailed: agg.hardFailed,
          softFailed: agg.softFailed,
          raw,
          judgeAttempts: attempts,
          judge: "ok",
        },
      });
      return results;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({
        name: HANDOVER_SCORE_NAMES.summary,
        value: null,
        pass: null,
        reason: `judge call failed: ${message}`,
        details: { length: text.length, judge: "unavailable" },
      });
      return results;
    }
  },
};