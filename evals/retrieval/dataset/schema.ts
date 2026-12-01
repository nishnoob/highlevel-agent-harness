import { z } from "zod";

export const CASE_CATEGORIES = [
  "kb_lookup",
  "chitchat",
  "skill_only",
  "ambiguous",
  "followup",
  "kb_absent",
] as const;
export type CaseCategory = (typeof CASE_CATEGORIES)[number];

export const RETRIEVAL_EXPECTATIONS = ["required", "forbidden", "optional"] as const;
export type RetrievalExpectation = (typeof RETRIEVAL_EXPECTATIONS)[number];

export const EXPECTED_BEHAVIORS = [
  "answer_grounded",
  "abstain_or_handover",
  "clarify",
  "greet",
  "skill_action",
] as const;
export type ExpectedBehavior = (typeof EXPECTED_BEHAVIORS)[number];

/** `id` is a KB document id = file basename without .md, e.g. "11-warranty-policy". */
const relevantDocSchema = z.object({
  id: z.string().min(1),
  /** Verbatim substring of the KB file proving the doc answers the question. Validated against knowledge-base/. */
  evidence: z.string().min(1),
  /** Graded relevance (1 = relevant, 2 = primary). Used for Precision/Recall; MRR uses any grade >= 1. */
  grade: z.number().int().min(1).max(2).default(1),
});

const requiredFactSchema = z.object({
  /** Short fact the answer must contain, e.g. "6 months". Matched case-insensitively against the reply. */
  text: z.string().min(1),
  /** Alternative phrasings that also satisfy this fact (e.g. "can't guarantee" for "does not guarantee"). */
  aliases: z.array(z.string().min(1)).default([]),
  /** Verbatim KB substring that supports this fact. Validated against knowledge-base/. */
  evidence: z.string().min(1),
  docId: z.string().min(1),
});

const historyTurnSchema = z.object({
  role: z.enum(["user", "agent"]),
  text: z.string().min(1),
});

export const evalCaseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "kebab-case id"),
    category: z.enum(CASE_CATEGORIES),
    /** Prior conversation turns seeded into the local messages table before the input arrives. */
    history: z.array(historyTurnSchema).default([]),
    /** The customer message that triggers the turn. */
    input: z.string().min(1),
    expect: z.object({
      retrieval: z.enum(RETRIEVAL_EXPECTATIONS),
      relevantDocs: z.array(relevantDocSchema).default([]),
      requiredFacts: z.array(requiredFactSchema).default([]),
      behavior: z.enum(EXPECTED_BEHAVIORS),
      /** For skill_only cases: tool expected to be invoked (e.g. "handover_to_human", "check_calendar_availability"). */
      expectedTool: z.string().optional(),
      /** Phrases/claims that must NOT appear in the reply (invented facts). Case-insensitive substrings. */
      forbiddenClaims: z.array(z.string().min(1)).default([]),
    }),
    tags: z.array(z.string()).default([]),
    notes: z.string().default(""),
  })
  .superRefine((c, ctx) => {
    if (c.expect.retrieval === "required" && c.expect.relevantDocs.length === 0) {
      ctx.addIssue({ code: "custom", path: ["expect", "relevantDocs"], message: "required retrieval needs relevantDocs" });
    }
    if (c.expect.retrieval === "forbidden" && c.expect.relevantDocs.length > 0) {
      ctx.addIssue({ code: "custom", path: ["expect", "relevantDocs"], message: "forbidden retrieval must not list relevantDocs" });
    }
  });

export type EvalCase = z.infer<typeof evalCaseSchema>;
export type RelevantDoc = EvalCase["expect"]["relevantDocs"][number];
