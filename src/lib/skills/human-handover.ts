import { z } from "zod";

import { registerSkill } from "@/lib/skills/registry";
import type { SkillDefinition } from "@/lib/skills/types";

export const humanHandoverSettingsSchema = z.object({
  tag: z
    .string()
    .trim()
    .default("human-handover")
    .describe("Tag added to the HighLevel contact on handover (leave blank to skip)."),
  assignedUserId: z
    .string()
    .default("")
    .meta({ ui: "user" })
    .describe("Default HighLevel team member assigned as contact owner on handover."),
  fallbackFinalMessage: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .default(
      "I'm connecting you with a team member who can help from here. Someone from our team will follow up with you shortly.",
    )
    .describe("Fallback closing message sent if the model fails to generate one after triggering handover."),
});

const defaultSettings = humanHandoverSettingsSchema.parse({});

const def: SkillDefinition = {
  id: "human_handover",
  name: "Human handover",
  settingsSchema: humanHandoverSettingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  buildToolContext: (_toolName, settings, turn) => {
    const parsed = humanHandoverSettingsSchema.parse(settings);
    return {
      locationId: turn.locationId,
      contactId: turn.contactId,
      tag: parsed.tag,
      assignedUserId: parsed.assignedUserId,
      fallbackFinalMessage: parsed.fallbackFinalMessage,
    };
  },
};

export function registerHumanHandoverSkill(): void {
  registerSkill(def);
}