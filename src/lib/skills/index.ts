export type { ToolDefinition, TurnContext, ToolExecuteContext } from "@/lib/skills/types";
export { toolDefinitionToAiSdk } from "@/lib/skills/types";
export {
  registerTool,
  getTool,
  listTools,
  getRegisteredToolNames,
  getSettingsKeyForTool,
  listToolSettingsGroups,
  type ToolSettingsGroupMeta,
} from "@/lib/skills/tool-registry";
export { resolveForTurn, type ResolvedSkillForTurn } from "@/lib/skills/registry";

import { registerBookAppointmentTool } from "@/lib/skills/tools/book-appointment";
import { registerCheckCalendarAvailabilityTool } from "@/lib/skills/tools/check-calendar-availability";
import { registerHandoverToHumanTool } from "@/lib/skills/tools/handover-to-human";
import { registerSearchKnowledgeBaseTool } from "@/lib/skills/tools/search-knowledge-base";
import { registerUpdateContactFieldTool } from "@/lib/skills/tools/update-contact-field";

let toolsRegistered = false;

function registerBuiltinTools(): void {
  registerCheckCalendarAvailabilityTool();
  registerBookAppointmentTool();
  registerUpdateContactFieldTool();
  registerHandoverToHumanTool();
  registerSearchKnowledgeBaseTool();
}

export function ensureToolsRegistered(): void {
  if (toolsRegistered) return;
  toolsRegistered = true;
  registerBuiltinTools();
}

/** @deprecated use ensureToolsRegistered */
export function ensureSkillsRegistered(): void {
  ensureToolsRegistered();
}