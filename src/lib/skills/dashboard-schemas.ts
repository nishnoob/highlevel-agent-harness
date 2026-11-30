import { z } from "zod";

import {
  getSkillStates,
  seedSkillStateIfMissing,
  upsertSkillState,
  type SkillState,
} from "@/lib/db/skills";
import { ensureSkillsRegistered } from "@/lib/skills";
import { getRegisteredToolNames, listTools } from "@/lib/skills/tool-registry";
import { getSkillById, listSkills } from "@/lib/skills/registry";
import type { SettingsField, SkillDashboardItem } from "@/lib/skills/dashboard-types";
import type { SkillDefinition } from "@/lib/skills/types";

// Server-only: imports the database. Client components must import from "@/lib/skills/dashboard-types".
export type { SettingsField, SkillDashboardItem };

export const patchSkillBodySchema = z
  .object({
    enabled: z.boolean().optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
    summary: z.string().trim().min(1).max(200).optional(),
    instructions: z.string().trim().min(1).max(8000).optional(),
    tools: z.array(z.string()).optional(),
  })
  .refine(
    (body) =>
      body.enabled !== undefined ||
      body.settings !== undefined ||
      body.summary !== undefined ||
      body.instructions !== undefined ||
      body.tools !== undefined,
    {
      message: "Provide at least one of enabled, settings, summary, instructions, or tools",
    },
  );

export type PatchSkillBody = z.infer<typeof patchSkillBodySchema>;

function titleCaseKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function jsonTypeToFieldType(
  prop: Record<string, unknown>,
): SettingsField["type"] | null {
  if (Array.isArray(prop.enum) && prop.enum.every((v) => typeof v === "string")) {
    return "enum";
  }
  const t = prop.type;
  if (t === "string") return "string";
  if (t === "number" || t === "integer") return "number";
  if (t === "boolean") return "boolean";
  if (Array.isArray(t)) {
    if (t.includes("string")) return "string";
    if (t.includes("number") || t.includes("integer")) return "number";
    if (t.includes("boolean")) return "boolean";
  }
  return null;
}

export function settingsFieldsFromZodSchema(schema: z.ZodType): SettingsField[] {
  const json = z.toJSONSchema(schema, { unrepresentable: "any" }) as {
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };

  const props = json.properties ?? {};
  const required = new Set(json.required ?? []);
  const fields: SettingsField[] = [];

  for (const key of Object.keys(props).sort()) {
    const prop = props[key] ?? {};
    const fieldType = jsonTypeToFieldType(prop);
    if (!fieldType) continue;

    const uiRaw = prop.ui;
    const ui =
      uiRaw === "calendar" ? ("calendar" as const) : uiRaw === "user" ? ("user" as const) : undefined;

    const field: SettingsField = {
      key,
      label: typeof prop.title === "string" ? prop.title : titleCaseKey(key),
      type: fieldType,
      optional: !required.has(key),
      description: typeof prop.description === "string" ? prop.description : undefined,
      ui,
    };

    if (fieldType === "enum" && Array.isArray(prop.enum)) {
      field.options = prop.enum.filter((v): v is string => typeof v === "string");
    }

    if (fieldType === "number") {
      if (typeof prop.minimum === "number") field.min = prop.minimum;
      if (typeof prop.maximum === "number") field.max = prop.maximum;
    }

    fields.push(field);
  }

  return fields;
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
  return { ...skill.defaultSettings };
}

function listAvailableToolsForDashboard(): Array<{ name: string; description: string }> {
  return listTools().map((t) => ({ name: t.name, description: t.description }));
}

export function skillDefinitionToDashboardItem(
  skill: SkillDefinition,
  state: SkillState | undefined,
  availableTools: Array<{ name: string; description: string }>,
): SkillDashboardItem {
  const enabled = state?.enabled ?? skill.defaultEnabled;
  const settings = resolveSkillSettings(skill, state?.settings);

  return {
    id: skill.id,
    name: skill.name,
    enabled,
    settings,
    settingsFields: settingsFieldsFromZodSchema(skill.settingsSchema),
    summary: state?.summary ?? "",
    instructions: state?.instructions ?? "",
    tools: state?.tools ?? [],
    availableTools,
  };
}

export async function listSkillDashboardItems(): Promise<SkillDashboardItem[]> {
  ensureSkillsRegistered();

  const listed = listSkills();
  await Promise.all(
    listed.map((skill) =>
      seedSkillStateIfMissing(skill.id, {
        enabled: skill.defaultEnabled,
        settings: skill.defaultSettings,
      }),
    ),
  );

  const states = await getSkillStates();
  const availableTools = listAvailableToolsForDashboard();

  return listed.map((entry) => {
    const def = getSkillById(entry.id);
    const state = states[entry.id];
    if (!def) {
      return {
        id: entry.id,
        name: entry.name,
        enabled: state?.enabled ?? entry.defaultEnabled,
        settings: { ...entry.defaultSettings, ...state?.settings },
        settingsFields: [],
        summary: state?.summary ?? "",
        instructions: state?.instructions ?? "",
        tools: state?.tools ?? [],
        availableTools,
      };
    }
    return skillDefinitionToDashboardItem(def, state, availableTools);
  });
}

export async function patchSkillDashboardItem(
  id: string,
  body: PatchSkillBody,
): Promise<
  | { ok: true; skill: SkillDashboardItem }
  | { ok: false; status: 404 }
  | { ok: false; status: 400; error: string; fieldErrors: Record<string, string[]> }
> {
  ensureSkillsRegistered();

  const def = getSkillById(id);
  const listed = listSkills().find((s) => s.id === id);
  if (!def || !listed) {
    return { ok: false, status: 404 };
  }

  const states = await getSkillStates();
  const current = states[id];

  let nextSettings = resolveSkillSettings(def, current?.settings);
  if (body.settings !== undefined) {
    const merged = { ...def.defaultSettings, ...current?.settings, ...body.settings };
    const parsed = def.settingsSchema.safeParse(merged);
    if (!parsed.success) {
      return {
        ok: false,
        status: 400,
        error: "Invalid settings",
        fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }
    nextSettings = parsed.data as Record<string, unknown>;
  }

  const nextEnabled = body.enabled ?? current?.enabled ?? def.defaultEnabled;
  let nextSummary = current?.summary ?? "";
  let nextInstructions = current?.instructions ?? "";
  let nextTools = current?.tools ?? [];

  if (body.summary !== undefined) {
    nextSummary = body.summary;
  }
  if (body.instructions !== undefined) {
    nextInstructions = body.instructions;
  }
  if (body.tools !== undefined) {
    const deduped = [...new Set(body.tools)];
    const registered = new Set(getRegisteredToolNames());
    const toolErrors: string[] = [];
    for (const toolName of deduped) {
      if (!registered.has(toolName)) {
        toolErrors.push(`Unknown tool: ${toolName}`);
      }
    }
    if (toolErrors.length > 0) {
      return {
        ok: false,
        status: 400,
        error: "Invalid tools",
        fieldErrors: { tools: toolErrors },
      };
    }
    nextTools = deduped;
  }

  await upsertSkillState(id, {
    enabled: nextEnabled,
    ...(body.settings !== undefined ? { settings: nextSettings } : {}),
    ...(body.summary !== undefined ? { summary: nextSummary } : {}),
    ...(body.instructions !== undefined ? { instructions: nextInstructions } : {}),
    ...(body.tools !== undefined ? { tools: nextTools } : {}),
  });

  const availableTools = listAvailableToolsForDashboard();
  const skill = skillDefinitionToDashboardItem(
    def,
    {
      enabled: nextEnabled,
      settings: nextSettings,
      summary: nextSummary,
      instructions: nextInstructions,
      tools: nextTools,
    },
    availableTools,
  );

  return { ok: true, skill };
}