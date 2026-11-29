import type { ModelMessage } from "ai";

import { ensureSkillsRegistered, listSkills } from "@/lib/skills";
import { getTool } from "@/lib/skills/tool-registry";

export type MessageToolCallSummary = {
  toolName: string;
  toolDescription: string;
  skillId: string;
  skillName: string;
  skillDescription: string;
  outcome: "ok" | "error";
};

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
      const raw = "output" in part ? part.output : undefined;
      if (typeof raw === "object" && raw !== null && "status" in raw && (raw as { status: string }).status === "error") {
        return "error";
      }
      return "ok";
    }
  }
  return "ok";
}

export function extractToolCallsFromParts(parts: ModelMessage[] | null | undefined): MessageToolCallSummary[] {
  if (!parts?.length) return [];
  ensureSkillsRegistered();
  const skills = listSkills();
  const toolNames = collectToolCallNames(parts);

  return toolNames.map((toolName) => {
    const toolDef = getTool(toolName);
    const skill = skills.find((s) => s.tools.some((t) => t.name === toolName));
    const listed = skill?.tools.find((t) => t.name === toolName);
    return {
      toolName,
      toolDescription: toolDef?.description ?? listed?.description ?? "",
      skillId: skill?.id ?? "unknown",
      skillName: skill?.name ?? "Unknown skill",
      skillDescription: skill?.description ?? "",
      outcome: toolOutcome(parts, toolName),
    };
  });
}