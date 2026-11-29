import { z } from "zod";

import { registerSkill } from "@/lib/skills/registry";
import type { SkillDefinition } from "@/lib/skills/types";

const settingsSchema = z.object({});

const defaultSettings = settingsSchema.parse({});

const def: SkillDefinition = {
  id: "update_contact_field",
  name: "Contact details",
  description: "Capture and save customer-provided contact information to the CRM.",
  tools: ["update_contact_field"],
  settingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  instructions: () =>
    [
      "## Contact details",
      "When the customer shares their name, email, phone, budget, or preferred time, save it with update_contact_field.",
      "Only store facts they actually told you—not assumptions or rhetorical mentions.",
      "If they want to book and email is missing on file, ask politely for email (and name if needed) before booking.",
    ].join("\n"),
  buildToolContext: (_toolName, _settings, turn) => ({
    locationId: turn.locationId,
    contactId: turn.contactId,
  }),
};

export function registerUpdateContactFieldSkill(): void {
  registerSkill(def);
}