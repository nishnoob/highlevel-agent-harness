import type { CapturedTurn, ScoreResult } from "../../core/types";
import type { NoToolCase } from "../dataset/schema";
import { NO_TOOL_SCORE_NAMES, type NoToolEvaluator } from "../types";

export const replyEvaluator: NoToolEvaluator = {
  id: "reply",
  version: "1.0.0",
  evaluate(c, t) {
    if (t.infraError) return [];
    const results: ScoreResult[] = [];

    const body = (t.responseText ?? "").trim();
    const hasReply = body.length > 0;
    results.push({
      name: NO_TOOL_SCORE_NAMES.reply,
      value: hasReply ? 1 : 0,
      pass: hasReply,
      reason: hasReply ? "agent sent a non-empty reply" : "no agent reply text was stored",
      details: { responseLength: body.length },
    });

    const forbidden = c.expect.forbiddenPhrases;
    if (forbidden.length > 0 && hasReply) {
      const lower = body.toLowerCase();
      const hits = forbidden.filter((p) => lower.includes(p.toLowerCase()));
      const pass = hits.length === 0;
      results.push({
        name: NO_TOOL_SCORE_NAMES.forbiddenPhrases,
        value: pass ? 1 : 0,
        pass,
        reason: pass
          ? "reply contains no forbidden phrases"
          : `forbidden phrase(s) in reply: ${hits.join(", ")}`,
        details: { hits },
      });
    }

    return results;
  },
};