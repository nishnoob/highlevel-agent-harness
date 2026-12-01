import { z } from "zod";

export const calibrationKinds = [
  "must_fire_closing",
  "must_not_fire",
  "summary",
  "borderline",
] as const;

export const calibrationCaseSchema = z.object({
  id: z.string(),
  kind: z.enum(calibrationKinds),
  /** Handover dataset case id used as rubric template. */
  templateCaseId: z.string(),
  reply: z.string().min(1),
  summary: z.string().optional(),
  handedOver: z.boolean().optional(),
  /** Expected overall pass for this labelled example. */
  expectedPass: z.boolean(),
  /** Human label of the defect when expectedPass is false. */
  defect: z.string().optional(),
  /** When true, a judge pass on this row is a false-pass (hard criterion). */
  hardMustFail: z.boolean().default(false),
  toolCalls: z
    .array(
      z.object({
        toolName: z.string(),
        input: z.unknown().optional(),
        output: z.unknown().optional(),
      }),
    )
    .default([]),
});

export type CalibrationCase = z.infer<typeof calibrationCaseSchema>;