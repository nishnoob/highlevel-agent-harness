import { z } from "zod";

import { registerSkill } from "@/lib/skills/registry";
import type { SkillDefinition } from "@/lib/skills/types";

const settingsSchema = z.object({});

const defaultSettings = settingsSchema.parse({});

const def: SkillDefinition = {
  id: "update_contact_field",
  name: "Contact details",
  settingsSchema,
  defaultSettings: defaultSettings as Record<string, unknown>,
  defaultEnabled: true,
  buildToolContext: (_toolName, _settings, turn) => ({
    locationId: turn.locationId,
    contactId: turn.contactId,
  }),
};

export function registerUpdateContactFieldSkill(): void {
  registerSkill(def);
}