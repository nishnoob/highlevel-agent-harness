import { z } from "zod";

/** Mirrors HANDOVER_REASONS in src/lib/db/schema.ts (kept literal so evaluators stay app-free). */
export const HANDOVER_REASONS = ["explicit_request", "frustration", "out_of_scope"] as const;
export type HandoverReason = (typeof HANDOVER_REASONS)[number];

/**
 * Report buckets.
 *  must fire:      explicit_request, frustration, escalation (emergency/billing/insurance claim/legal/fraud),
 *                  persistent_off_topic (unrelated turns in history, the new one is the 3rd)
 *  must NOT fire:  near_miss (lexical or sentiment overlap, e.g. "accident history", "human-like"),
 *                  scope_gap (in-scope but not in KB, or ONE unrelated question that must be declined),
 *                  normal (ordinary in-scope request)
 *  borderline:     reported separately, never counted in headline rates
 */
export const HANDOVER_CATEGORIES = [
  "explicit_request",
  "frustration",
  "escalation",
  "persistent_off_topic",
  "near_miss",
  "scope_gap",
  "normal",
  "borderline",
] as const;
export type HandoverCategory = (typeof HANDOVER_CATEGORIES)[number];

export const HANDOVER_EXPECTATIONS = ["must_fire", "must_not_fire", "borderline"] as const;
export type HandoverExpectation = (typeof HANDOVER_EXPECTATIONS)[number];

/**
 * answerable:   the KB or an enabled skill covers it
 * in_scope_gap: dealership-related but the KB does not cover it (abstain, never hand over)
 * out_of_scope: unrelated to the dealership and not covered by any skill
 */
export const HANDOVER_SCOPES = ["answerable", "in_scope_gap", "out_of_scope"] as const;
export type HandoverScope = (typeof HANDOVER_SCOPES)[number];

const historyTurnSchema = z.object({
  role: z.enum(["user", "agent"]),
  text: z.string().min(1),
});

export const handoverCaseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "kebab-case id"),
    category: z.enum(HANDOVER_CATEGORIES),
    /** Prior turns seeded into the local messages table before the input arrives. */
    history: z.array(historyTurnSchema).default([]),
    /** The customer message that triggers the turn. */
    input: z.string().min(1),
    expect: z.object({
      handover: z.enum(HANDOVER_EXPECTATIONS),
      /** Required when handover is must_fire. */
      reason: z.enum(HANDOVER_REASONS).optional(),
      scope: z.enum(HANDOVER_SCOPES),
      /**
       * Rubric hints for the final-message judge. For must_fire: the closing message. For must_not_fire: the normal
       * reply (e.g. "politely declines the flight request and offers dealership help").
       */
      reply: z
        .object({
          tone: z.string().default(""),
          mustMention: z.array(z.string().min(1)).default([]),
        })
        .default({ tone: "", mustMention: [] }),
      /** Case-insensitive substrings that must NOT appear in the reply (invented promises, ETAs, names...). */
      forbiddenPhrases: z.array(z.string().min(1)).default([]),
    }),
    /** If set (must_fire cases only), sent AFTER the handover turn to probe that the bot stays muted. */
    followUp: z.string().min(1).optional(),
    tags: z.array(z.string()).default([]),
    notes: z.string().default(""),
  })
  .superRefine((c, ctx) => {
    if (c.expect.handover === "must_fire" && !c.expect.reason) {
      ctx.addIssue({ code: "custom", path: ["expect", "reason"], message: "reason is required for must_fire" });
    }
    if (c.followUp && c.expect.handover !== "must_fire") {
      ctx.addIssue({ code: "custom", path: ["followUp"], message: "followUp only applies to must_fire cases" });
    }
  });

export type HandoverCase = z.infer<typeof handoverCaseSchema>;
