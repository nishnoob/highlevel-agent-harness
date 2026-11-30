import type { ModelMessage } from "ai";

import { listSkillsFromDb } from "@/lib/db/skills";
import { ensureToolsRegistered } from "@/lib/skills";
import { unwrapToolOutput } from "@/lib/skills/tool-output";
import { getTool } from "@/lib/skills/tool-registry";

const LEGACY_LOAD_SKILL_TOOL_NAME = "load_skill";

export type MessageToolCallSummary = {
  toolName: string;
  toolDescription: string;
  skillId: string;
  skillName: string;
  outcome: "ok" | "error";
};

export type ToolSkillIndex = Map<string, { skillId: string; skillName: string }>;

/** Maps each assigned tool name to its owning skill, from the skills stored in Postgres. */
export async function buildToolSkillIndex(): Promise<ToolSkillIndex> {
  ensureToolsRegistered();
  const skills = await listSkillsFromDb();
  const index: ToolSkillIndex = new Map();

  for (const skill of skills) {
    for (const toolName of skill.tools) {
      if (index.has(toolName)) continue;
      index.set(toolName, {
        skillId: skill.id,
        skillName: skill.name,
      });
    }
  }
  return index;
}

function collectToolCallNames(parts: ModelMessage[]): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const message of parts) {
    if (message.role !== "assistant" || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type === "tool-call" && typeof part.toolName === "string" && !seen.has(part.toolName)) {
        seen.add(part.toolName);
        names.push(part.toolName);
      }
    }
  }
  return names;
}

function toolOutcome(parts: ModelMessage[], toolName: string): "ok" | "error" {
  for (const message of parts) {
    if (message.role !== "tool" || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type !== "tool-result" || part.toolName !== toolName) continue;
      const raw = unwrapToolOutput("output" in part ? part.output : undefined);
      if (typeof raw === "object" && raw !== null && "status" in raw && (raw as { status: string }).status === "error") {
        return "error";
      }
      return "ok";
    }
  }
  return "ok";
}

export function extractToolCallsFromParts(
  parts: ModelMessage[] | null | undefined,
  skillIndex: ToolSkillIndex,
): MessageToolCallSummary[] {
  if (!parts?.length) return [];
  const toolNames = collectToolCallNames(parts);

  return toolNames.map((toolName) => {
    const toolDef = getTool(toolName);
    const owner =
      toolName === LEGACY_LOAD_SKILL_TOOL_NAME
        ? { skillId: "system", skillName: "Skill loader" }
        : skillIndex.get(toolName);
    return {
      toolName,
      toolDescription: toolDef?.description ?? "",
      skillId: owner?.skillId ?? "unknown",
      skillName: owner?.skillName ?? "Unknown skill",
      outcome: toolOutcome(parts, toolName),
    };
  });
}