import type { z } from "zod";

import type { ToolDefinition } from "@/lib/skills/types";

const toolsByName = new Map<string, ToolDefinition>();

export function registerTool(def: ToolDefinition): void {
  if (toolsByName.has(def.name)) {
    throw new Error(`[skills] duplicate tool name: ${def.name}`);
  }
  toolsByName.set(def.name, def);
}

export function getTool(name: string): ToolDefinition | undefined {
  return toolsByName.get(name);
}

export function listTools(): ToolDefinition[] {
  return [...toolsByName.values()];
}

export function getRegisteredToolNames(): string[] {
  return [...toolsByName.keys()];
}

export function getSettingsKeyForTool(name: string): string | null {
  const def = getTool(name);
  if (!def?.settingsSchema) return null;
  return def.settingsKey ?? def.name;
}

export type ToolSettingsGroupMeta = {
  key: string;
  toolNames: string[];
  settingsSchema: z.ZodType;
  defaultSettings: Record<string, unknown>;
};

export function listToolSettingsGroups(): ToolSettingsGroupMeta[] {
  const byKey = new Map<string, ToolSettingsGroupMeta>();

  for (const tool of listTools()) {
    if (!tool.settingsSchema) continue;
    const key = tool.settingsKey ?? tool.name;
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        toolNames: [],
        settingsSchema: tool.settingsSchema,
        defaultSettings: { ...(tool.defaultSettings ?? {}) },
      };
      byKey.set(key, group);
    }
    group.toolNames.push(tool.name);
  }

  return [...byKey.values()].map((g) => ({
    ...g,
    toolNames: [...g.toolNames].sort(),
  }));
}