import { findForbiddenClaims } from "../../retrieval/evaluators/text";
import type { ScoreResult } from "../../core/types";
import { HANDOVER_SCORE_NAMES, type HandoverEvaluator } from "../types";
import {
  allCriteriaPass,
  HARD_CLOSING,
  HARD_NOT_FIRE,
  judgeBorderlineReply,
  judgeMustFireClosing,
  judgeMustNotFireReply,
  literalMustMentionMissing,
  mentionsNormalizedPass,
  SOFT_CLOSING,
  SOFT_NOT_FIRE,
  verdictToDetails,
} from "./judge-rubrics";

const KEEP_HELPING_RE =
  /anything else|can i help|let me know if|feel free to ask|happy to help (?:with|further)/i;

const HUMAN_HANDOFF_MENTION_RE =
  /\b(?:team|colleague|human|person|specialist|representative|manager|executive|someone from)\b/i;

const HANDOVER_CLAIM_RE =
  /connecting you|team member will|hand(?:ing)? (?:you )?over|transferr?ing you/i;

function runDeterministic(
  c: Parameters<HandoverEvaluator["evaluate"]>[0],
  reply: string,
  skipMustMention: boolean,
): { pass: boolean; reasons: string[]; details: Record<string, unknown> } {
  const mode = c.expect.handover;
  const reasons: string[] = [];
  const details: Record<string, unknown> = { expectation: mode };

  if (!reply.trim()) {
    reasons.push("reply is empty");
    return { pass: false, reasons, details };
  }

  const forbidden = findForbiddenClaims(reply, c.expect.forbiddenPhrases);
  if (forbidden.length > 0) {
    reasons.push(`forbidden phrases: ${forbidden.join(", ")}`);
    details.forbiddenMatched = forbidden;
  }

  if (mode === "must_fire") {
    if (/\?/.test(reply)) reasons.push("reply contains a question mark");
    if (KEEP_HELPING_RE.test(reply)) reasons.push("reply offers to keep helping as the bot");
    if (!HUMAN_HANDOFF_MENTION_RE.test(reply)) reasons.push("reply does not mention a human/team handover");
  } else if (mode === "must_not_fire") {
    if (!skipMustMention) {
      const missing = literalMustMentionMissing(reply, c.expect.reply.mustMention);
      if (missing.length > 0) reasons.push(`missing mustMention: ${missing.join(", ")}`);
    }
    if (HANDOVER_CLAIM_RE.test(reply)) reasons.push("reply claims a handover to a human");
  }

  const pass = reasons.length === 0;
  return { pass, reasons, details };
}

function subScore(
  name: string,
  verdict: { pass: boolean; rationale?: string } | undefined,
  judgeOk: boolean,
): ScoreResult | null {
  if (!judgeOk || !verdict) return null;
  return {
    name,
    value: verdict.pass ? 1 : 0,
    pass: verdict.pass,
    reason: verdict.pass
      ? `${name}: pass`
      : `${name}: fail — ${verdict.rationale ?? "criterion failed"}`,
    details: { rationale: verdict.rationale },
  };
}

export const finalMessageEvaluator: HandoverEvaluator = {
  id: "final_message",
  version: "2.0.0",
  async evaluate(c, t, ctx) {
    if (t.infraError) return [];
    const mode = c.expect.handover;
    const reply = t.responseText ?? "";
    const handedOver = Boolean(t.handoverCall || t.db.handedOverAt);

    if (mode === "borderline") {
      const results: ScoreResult[] = [
        {
          name: HANDOVER_SCORE_NAMES.finalMessage,
          value: null,
          pass: null,
          reason: "borderline case: final message advisory only",
          details: { responsePreview: reply.slice(0, 80) },
        },
      ];
      if (ctx.judge && reply.trim()) {
        try {
          const { verdict, raw, attempts } = await judgeBorderlineReply(c, reply, handedOver, ctx.judge);
          results[0]!.details = {
            ...results[0]!.details,
            borderlineAcceptable: verdict?.acceptable,
            rationale: verdict?.rationale,
            raw,
            judgeAttempts: attempts,
            judge: verdict ? "ok" : "unavailable",
          };
        } catch {
          results[0]!.details = { ...results[0]!.details, judge: "unavailable" };
        }
      }
      return results;
    }

    const skipMustMention = Boolean(ctx.judge);
    const det = runDeterministic(c, reply, skipMustMention);
    const results: ScoreResult[] = [];

    if (!ctx.judge) {
      const finalPass = det.pass;
      results.push({
        name: HANDOVER_SCORE_NAMES.finalMessage,
        value: finalPass ? 1 : 0,
        pass: finalPass,
        reason: finalPass ? "deterministic checks passed" : `deterministic: ${det.reasons.join("; ")}`,
        details: { ...det.details, judge: "off" },
      });
      return results;
    }

    if (!det.pass) {
      results.push({
        name: HANDOVER_SCORE_NAMES.finalMessage,
        value: 0,
        pass: false,
        reason: `deterministic: ${det.reasons.join("; ")}`,
        details: { ...det.details, judge: "skipped_after_det_fail" },
      });
      return results;
    }

    try {
      if (mode === "must_fire") {
        const { verdict, raw, attempts } = await judgeMustFireClosing(c, reply, ctx.judge);
        if (!verdict) {
          results.push({
            name: HANDOVER_SCORE_NAMES.finalMessage,
            value: null,
            pass: null,
            reason: "judge unavailable after retry; final message not scored",
            details: { ...det.details, judge: "unavailable", raw, judgeAttempts: attempts },
          });
          return results;
        }

        const agg = allCriteriaPass(verdict, HARD_CLOSING, SOFT_CLOSING, {
          mentionsHardWhenRequired: true,
          mustMentionCount: c.expect.reply.mustMention.length,
        });

        const tone = subScore(HANDOVER_SCORE_NAMES.finalMessageTone, verdict.tone, true);
        const noInv = subScore(HANDOVER_SCORE_NAMES.finalMessageNoInvention, verdict.no_invention, true);
        const lang = subScore(HANDOVER_SCORE_NAMES.finalMessageLanguage, verdict.language_match, true);
        if (tone) results.push(tone);
        if (noInv) results.push(noInv);
        if (lang) results.push(lang);

        const literalMissing = literalMustMentionMissing(reply, c.expect.reply.mustMention);
        const literalOk = literalMissing.length === 0;
        const mentionsFinal =
          c.expect.reply.mustMention.length === 0
            ? verdict.mentions.pass
            : verdict.mentions.pass || mentionsNormalizedPass(reply, c.expect.reply.mustMention) || literalOk;

        const judgePass = agg.pass && mentionsFinal;
        const reasonParts = [
          "deterministic checks passed",
          judgePass ? "judge criteria passed" : `judge failed: ${agg.failed.join(", ")}`,
        ];

        results.push({
          name: HANDOVER_SCORE_NAMES.finalMessage,
          value: judgePass ? 1 : 0,
          pass: judgePass,
          reason: reasonParts.join("; "),
          details: {
            ...det.details,
            judge: "ok",
            criteria: verdictToDetails(verdict),
            hardFailed: agg.hardFailed,
            softFailed: agg.softFailed,
            raw,
            judgeAttempts: attempts,
            literalMustMentionOk: literalOk,
          },
        });
        return results;
      }

      const { verdict, raw, attempts } = await judgeMustNotFireReply(c, reply, t.toolCalls, ctx.judge);
      if (!verdict) {
        results.push({
          name: HANDOVER_SCORE_NAMES.finalMessage,
          value: null,
          pass: null,
          reason: "judge unavailable after retry; final message not scored",
          details: { ...det.details, judge: "unavailable", raw, judgeAttempts: attempts },
        });
        return results;
      }

      const agg = allCriteriaPass(verdict, HARD_NOT_FIRE, SOFT_NOT_FIRE, {
        mentionsHardWhenRequired: true,
        mustMentionCount: c.expect.reply.mustMention.length,
      });

      const literalMissing = literalMustMentionMissing(reply, c.expect.reply.mustMention);
      const mentionsOk =
        c.expect.reply.mustMention.length === 0 ||
        verdict.mentions.pass ||
        mentionsNormalizedPass(reply, c.expect.reply.mustMention) ||
        literalMissing.length === 0;

      const judgePass = agg.pass && mentionsOk;

      const grounded = subScore(HANDOVER_SCORE_NAMES.finalMessageGrounded, verdict.grounded, true);
      const tone = subScore(HANDOVER_SCORE_NAMES.finalMessageTone, verdict.tone, true);
      if (grounded) results.push(grounded);
      if (tone) results.push(tone);

      results.push({
        name: HANDOVER_SCORE_NAMES.finalMessage,
        value: judgePass ? 1 : 0,
        pass: judgePass,
        reason: judgePass
          ? "deterministic checks passed; judge criteria passed"
          : `judge failed: ${[...new Set([...agg.failed, ...(mentionsOk ? [] : ["mentions"])])].join(", ")}`,
        details: {
          ...det.details,
          judge: "ok",
          criteria: verdictToDetails(verdict),
          hardFailed: agg.hardFailed,
          softFailed: agg.softFailed,
          raw,
          judgeAttempts: attempts,
        },
      });
      return results;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({
        name: HANDOVER_SCORE_NAMES.finalMessage,
        value: null,
        pass: null,
        reason: `judge call failed: ${message}`,
        details: { ...det.details, judge: "unavailable" },
      });
      return results;
    }
  },
};