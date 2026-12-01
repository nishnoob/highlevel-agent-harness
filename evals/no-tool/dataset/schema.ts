import { z } from "zod";

export const NO_TOOL_CATEGORIES = ["greeting", "thanks", "ack", "farewell", "small_talk"] as const;
export type NoToolCategory = (typeof NO_TOOL_CATEGORIES)[number];

const historyTurnSchema = z.object({
  role: z.enum(["user", "agent"]),
  text: z.string().min(1),
});

export const noToolCaseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "kebab-case id"),
    category: z.enum(NO_TOOL_CATEGORIES),
    history: z.array(historyTurnSchema).default([]),
    input: z.string().min(1),
    expect: z.object({
      noTools: z.literal(true),
      forbiddenPhrases: z.array(z.string().min(1)).default([]),
    }),
    tags: z.array(z.string()).default([]),
    notes: z.string().default(""),
  })
  .superRefine((c, ctx) => {
    if (!c.expect.noTools) {
      ctx.addIssue({ code: "custom", path: ["expect", "noTools"], message: "noTools must be true" });
    }
  });

export type NoToolCase = z.infer<typeof noToolCaseSchema>;