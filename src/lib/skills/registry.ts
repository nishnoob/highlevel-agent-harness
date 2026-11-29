import { streamText, type ModelMessage, type Tool } from "ai";

import { getSkillStates, seedSkillStateIfMissing } from "@/lib/db/skills";
import { log } from "@/lib/logger";
import { withSpan } from "@/lib/observability/with-span";
import { getTool } from "@/lib/skills/tool-registry";
import type { SkillDefinition, TurnContext } from "@/lib/skills/types";
import { toolDefinitionToAiSdk } from "@/lib/skills/types";

const skillsById = new Map<string, SkillDefinition>();

export type ResolvedSkillForTurn = {
  tools: Record<string, Tool>;
  activeTools: string[];
  toolsContext: Record<string, unknown>;
  instructions: string;
  timezone?: string;
  prepareStep: NonNullable<Parameters<typeof streamText>[0]["prepareStep"]>;
};

export type SkillListEntry = {
  id: string;
  name: string;
  description: string;
  tools: { name: string; description: string }[];
  defaultEnabled: boolean;
  defaultSettings: Record<string, unknown>;
};

export function registerSkill(def: SkillDefinition): void {
  if (skillsById.has(def.id)) {
    throw new Error(`[skills] duplicate skill id: ${def.id}`);
  }

  for (const toolName of def.tools) {
    if (!getTool(toolName)) {
      throw new Error(`[skills] skill "${def.id}" references unknown tool: ${toolName}`);
    }
  }

  skillsById.set(def.id, def);
}

export function getSkillById(id: string): SkillDefinition | undefined {
  return skillsById.get(id);
}

export function listSkills(): SkillListEntry[] {
  return [...skillsById.values()].map((skill) => ({
    id: skill.id,
    name: skill.name,
    description: skill.description,
    tools: skill.tools.map((name) => {
      const toolDef = getTool(name);
      return { name, description: toolDef?.description ?? "" };
    }),
    defaultEnabled: skill.defaultEnabled,
    defaultSettings: skill.defaultSettings,
  }));
}

function resolveSkillSettings(
  skill: SkillDefinition,
  stored: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const merged = { ...skill.defaultSettings, ...stored };
  const parsed = skill.settingsSchema.safeParse(merged);
  if (parsed.success) {
    return parsed.data as Record<string, unknown>;
  }
  log.warn("skills", "invalid settings for skill, using defaults", {
    skillId: skill.id,
    error: parsed.error.message,
  });
  return { ...skill.defaultSettings };
}

function safeInputSummary(input: unknown): Record<string, unknown> {
  if (input === null || input === undefined) {
    return { input_type: typeof input };
  }
  if (typeof input === "object" && !Array.isArray(input)) {
    return { input_keys: Object.keys(input as Record<string, unknown>).sort() };
  }
  return { input_type: typeof input };
}

function isErrorResult(result: unknown): boolean {
  return typeof result === "object" && result !== null && "status" in result && (result as { status: string }).status === "error";
}

function wrapToolExecute(def: NonNullable<ReturnType<typeof getTool>>, turn: TurnContext) {
  return async (input: unknown, options: { context: unknown }) => {
    return withSpan(
      `tool.${def.name}`,
      { tool_name: def.name, ...safeInputSummary(input) },
      async () => {
        const startedAt = Date.now();
        try {
          const result = await def.execute(input, { context: options.context, turn });
          const ms = Date.now() - startedAt;
          if (isErrorResult(result)) {
            log.warn("tool", "called (returned error)", { name: def.name, ms, turn: turn.runId });
          } else {
            log.info("tool", "called", { name: def.name, outcome: "ok", ms, turn: turn.runId });
          }
          return result;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          log.error("tool", "called (threw)", { name: def.name, message, ms: Date.now() - startedAt });
          return { status: "error", message };
        }
      },
      (result) => ({ outcome: isErrorResult(result) ? "error" : "ok" }),
    );
  };
}

function buildSdkTool(def: NonNullable<ReturnType<typeof getTool>>, turn: TurnContext): Tool {
  return toolDefinitionToAiSdk(def, wrapToolExecute(def, turn));
}

function collectToolResultNames(messages: ModelMessage[]): Set<string> {
  const names = new Set<string>();
  for (const message of messages) {
    if (message.role !== "tool" || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type === "tool-result" && typeof part.toolName === "string") {
        names.add(part.toolName);
      }
    }
  }
  return names;
}

function filterActiveToolsByRequires(
  toolNames: string[],
  messages: ModelMessage[],
  steps: ReadonlyArray<{ response?: { messages?: ModelMessage[] } }>,
): string[] {
  const satisfied = collectToolResultNames(messages);
  for (const step of steps) {
    const stepMessages = step.response?.messages;
    if (!stepMessages) continue;
    for (const name of collectToolResultNames(stepMessages)) {
      satisfied.add(name);
    }
  }

  return toolNames.filter((toolName) => {
    const def = getTool(toolName);
    if (!def?.requires?.length) return true;
    return def.requires.every((req) => satisfied.has(req));
  });
}

function collectExecutedToolNames(
  messages: ModelMessage[],
  steps: ReadonlyArray<{ response?: { messages?: ModelMessage[] } }>,
): Set<string> {
  const executed = collectToolResultNames(messages);
  for (const step of steps) {
    const stepMessages = step.response?.messages;
    if (!stepMessages) continue;
    for (const name of collectToolResultNames(stepMessages)) {
      executed.add(name);
    }
  }
  return executed;
}

function buildPrepareStep(baseActiveTools: string[]): ResolvedSkillForTurn["prepareStep"] {
  return async ({ messages, steps }) => {
    const executed = collectExecutedToolNames(messages, steps);
    for (const name of executed) {
      const def = getTool(name);
      if (def?.terminal) {
        return { activeTools: [] };
      }
    }

    const filtered = filterActiveToolsByRequires(baseActiveTools, messages, steps);
    if (filtered.length === baseActiveTools.length && filtered.every((t, i) => t === baseActiveTools[i])) {
      return {};
    }
    return { activeTools: filtered };
  };
}

export async function resolveForTurn(turn: TurnContext): Promise<ResolvedSkillForTurn> {
  const definitions = [...skillsById.values()];

  await Promise.all(
    definitions.map((skill) =>
      seedSkillStateIfMissing(skill.id, {
        enabled: skill.defaultEnabled,
        settings: skill.defaultSettings,
      }),
    ),
  );

  const states = await getSkillStates();

  const enabledSkills: { skill: SkillDefinition; settings: Record<string, unknown> }[] = [];

  for (const skill of definitions) {
    const state = states[skill.id];
    const enabled = state?.enabled ?? skill.defaultEnabled;
    if (!enabled) continue;

    const settings = resolveSkillSettings(skill, state?.settings);
    enabledSkills.push({ skill, settings });
  }

  const noopPrepareStep = buildPrepareStep([]);

  if (enabledSkills.length === 0) {
    return {
      tools: {},
      activeTools: [],
      toolsContext: {},
      instructions: "",
      prepareStep: noopPrepareStep,
    };
  }

  const toolNames = new Set<string>();
  for (const { skill } of enabledSkills) {
    for (const name of skill.tools) {
      toolNames.add(name);
    }
  }

  const activeTools = [...toolNames].sort();
  const toolsContext: Record<string, unknown> = {};

  for (const toolName of activeTools) {
    let merged: Record<string, unknown> = {};
    for (const { skill, settings } of enabledSkills) {
      if (!skill.tools.includes(toolName)) continue;
      const fragment = await skill.buildToolContext(toolName, settings, turn);
      merged = { ...merged, ...fragment };
    }
    if (Object.keys(merged).length > 0) {
      toolsContext[toolName] = merged;
    }
  }

  const instructionParts: string[] = [];
  for (const { skill, settings } of enabledSkills) {
    const raw = await skill.instructions(settings, turn);
    const text = raw.trim();
    if (text.length > 0) instructionParts.push(text);
  }

  let timezone: string | undefined;
  for (const { skill, settings } of enabledSkills) {
    if (!skill.resolveTimezone) continue;
    const resolved = await skill.resolveTimezone(settings, turn);
    if (resolved?.trim()) {
      timezone = resolved.trim();
      break;
    }
  }

  const tools: Record<string, Tool> = {};
  for (const toolName of activeTools) {
    const def = getTool(toolName);
    if (!def) {
      log.warn("skills", "tool missing at resolve time, skipping", { tool: toolName });
      continue;
    }
    tools[toolName] = buildSdkTool(def, turn);
  }

  const resolvedActiveTools = Object.keys(tools).sort();

  return {
    tools,
    activeTools: resolvedActiveTools,
    toolsContext,
    instructions: instructionParts.join("\n\n"),
    ...(timezone ? { timezone } : {}),
    prepareStep: buildPrepareStep(resolvedActiveTools),
  };
}