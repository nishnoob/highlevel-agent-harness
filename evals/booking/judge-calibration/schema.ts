import { z } from "zod";

import { BOOKING_CATEGORIES, BOOKING_OUTCOMES } from "../dataset/schema";
import { BOOKING_JUDGE_CRITERIA } from "../evaluators/judge-rubrics";

const toolCallSchema = z.object({
  toolName: z.string(),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
});

const stepSchema = z.object({
  customerMessage: z.string().min(1),
  reply: z.string(),
  toolCalls: z.array(toolCallSchema).default([]),
});

export const calibrationCaseSchema = z.object({
  id: z.string(),
  category: z.enum(BOOKING_CATEGORIES),
  outcome: z.enum(BOOKING_OUTCOMES),
  history: z
    .array(z.object({ role: z.enum(["user", "agent"]), text: z.string().min(1) }))
    .default([]),
  steps: z.array(stepSchema).min(1),
  replyTone: z.string().default(""),
  /** Expected pass per criterion id (subset allowed; missing keys are not scored). */
  expectedCriteria: z.record(z.enum(BOOKING_JUDGE_CRITERIA), z.boolean()),
  /** Expected overall pass (all applicable criteria must match). */
  expectedPass: z.boolean(),
  defect: z.string().optional(),
  hardMustFail: z.boolean().default(false),
});

export type CalibrationCase = z.infer<typeof calibrationCaseSchema>;