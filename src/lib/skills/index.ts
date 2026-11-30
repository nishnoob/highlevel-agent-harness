export type { ToolDefinition, SkillDefinition, TurnContext, ToolExecuteContext } from "@/lib/skills/types";
export { toolDefinitionToAiSdk } from "@/lib/skills/types";
export { registerTool, getTool, listTools, getRegisteredToolNames } from "@/lib/skills/tool-registry";
export {
  registerSkill,
  getSkillById,
  listSkills,
  resolveForTurn,
  type ResolvedSkillForTurn,
  type SkillListEntry,
} from "@/lib/skills/registry";

import { registerAppointmentBookingSkill } from "@/lib/skills/appointment-booking";
import { registerHumanHandoverSkill } from "@/lib/skills/human-handover";
import { registerUpdateContactFieldSkill } from "@/lib/skills/update-contact-field-skill";
import { registerBookAppointmentTool } from "@/lib/skills/tools/book-appointment";
import { registerCheckCalendarAvailabilityTool } from "@/lib/skills/tools/check-calendar-availability";
import { registerKnowledgeBaseSkill } from "@/lib/skills/knowledge-base";
import { registerHandoverToHumanTool } from "@/lib/skills/tools/handover-to-human";
import { registerSearchKnowledgeBaseTool } from "@/lib/skills/tools/search-knowledge-base";
import { registerUpdateContactFieldTool } from "@/lib/skills/tools/update-contact-field";

let builtinsRegistered = false;

function registerBuiltinTools(): void {
  registerCheckCalendarAvailabilityTool();
  registerBookAppointmentTool();
  registerUpdateContactFieldTool();
  registerHandoverToHumanTool();
  registerSearchKnowledgeBaseTool();
}

function registerBuiltinSkills(): void {
  registerAppointmentBookingSkill();
  registerUpdateContactFieldSkill();
  registerHumanHandoverSkill();
  registerKnowledgeBaseSkill();
}

export function ensureSkillsRegistered(): void {
  if (builtinsRegistered) return;
  builtinsRegistered = true;
  registerBuiltinTools();
  registerBuiltinSkills();
}