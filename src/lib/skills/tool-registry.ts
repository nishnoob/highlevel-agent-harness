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