import { createHash } from "node:crypto";

import { listLocationUsers } from "@/lib/crm/users";
import { getAllToolSettings, getSkillByIdFromDb } from "@/lib/db/skills";

import type { ExpectedCrm, HandoverSettings } from "../types";

const TOOL_SETTINGS_KEY = "handover_to_human";
const HANDOVER_SKILL_ID = "human_handover";
const HANDOVER_TOOL_NAME = "handover_to_human";

/**
 * Defaults mirrored from `src/lib/skills/tools/handover-to-human.ts` (`handoverSettingsSchema.parse({})`).
 * Do not import that module here (tool registration side effects).
 */
const DEFAULT_HANDOVER_SETTINGS: HandoverSettings = {
  tag: "human-handover",
  assignedUserId: "",
  fallbackFinalMessage:
    "I'm connecting you with a team member who can help from here. Someone from our team will follow up with you shortly.",
};

function mergeHandoverSettings(raw: Record<string, unknown>): HandoverSettings {
  const tag = typeof raw.tag === "string" ? raw.tag : DEFAULT_HANDOVER_SETTINGS.tag;
  const assignedUserId =
    typeof raw.assignedUserId === "string" ? raw.assignedUserId : DEFAULT_HANDOVER_SETTINGS.assignedUserId;
  const fallbackFinalMessage =
    typeof raw.fallbackFinalMessage === "string" && raw.fallbackFinalMessage.trim()
      ? raw.fallbackFinalMessage.trim()
      : DEFAULT_HANDOVER_SETTINGS.fallbackFinalMessage;
  return { tag, assignedUserId, fallbackFinalMessage };
}

export async function readHandoverSettings(): Promise<HandoverSettings> {
  const all = await getAllToolSettings();
  return mergeHandoverSettings(all[TOOL_SETTINGS_KEY] ?? {});
}

export function deriveExpectedCrm(settings: HandoverSettings, baselineOwnerId: string | null): ExpectedCrm {
  const tagTrim = settings.tag.trim();
  const ownerTrim = settings.assignedUserId.trim();
  return {
    tag: tagTrim.length > 0 ? tagTrim : null,
    ownerId: ownerTrim.length > 0 ? ownerTrim : null,
    baselineOwnerId,
  };
}

export async function readHandoverSkillStatus(): Promise<{
  enabled: boolean;
  hasTool: boolean;
  instructionsSha256: string | null;
}> {
  const skill = await getSkillByIdFromDb(HANDOVER_SKILL_ID);
  if (!skill) {
    return { enabled: false, hasTool: false, instructionsSha256: null };
  }
  const instructionsSha256 = createHash("sha256").update(skill.instructions, "utf8").digest("hex");
  return {
    enabled: skill.enabled,
    hasTool: skill.tools.includes(HANDOVER_TOOL_NAME),
    instructionsSha256,
  };
}

export async function lookupOwnerName(locationId: string, ownerId: string): Promise<string | null> {
  const result = await listLocationUsers(locationId);
  if ("error" in result) return null;
  return result.users.find((u) => u.id === ownerId)?.name ?? null;
}