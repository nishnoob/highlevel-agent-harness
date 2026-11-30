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
  description:
    "Detect explicit human requests, frustration, or out-of-scope topics; tag the contact, assign an owner, send a closing message, and stop the bot for that conversation.",
  tools: ["handover_to_human"],
  settingsSchema: humanHandoverSettingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  instructions: () =>
    [
      "## Human handover",
      "Call handover_to_human immediately (do not use other tools in the same turn) when any of these apply:",
      "- explicit_request: the customer asks for a real person, agent, manager, or human support.",
      "- frustration: anger, hostility, insults, or repeated failure to resolve their issue despite your help.",
      "- out_of_scope: emergencies or accidents, billing disputes, insurance claims or complaints, legal matters, or persistent questions unrelated to this dealership (e.g. flights, unrelated services).",
      "Pick the best-matching reason and write a concise summary (what they need, in plain language).",
      "After the tool succeeds, send one warm, situation-appropriate closing message. Do not ask follow-up questions or offer to keep helping as the bot.",
    ].join("\n"),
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