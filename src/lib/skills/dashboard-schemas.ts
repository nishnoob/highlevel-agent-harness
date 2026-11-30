import { randomBytes } from "crypto";
import { z } from "zod";

import {
  createSkill,
  deleteSkill,
  getAllToolSettings,
  getSkillByIdFromDb,
  listSkillsFromDb,
  upsertSkillState,
  upsertToolSettings,
} from "@/lib/db/skills";
import { ensureToolsRegistered } from "@/lib/skills";
import { getRegisteredToolNames, listToolSettingsGroups, listTools } from "@/lib/skills/tool-registry";
import type { SettingsField, SkillDashboardItem, ToolSettingsGroup } from "@/lib/skills/dashboard-types";
import { createSkillFormSchema } from "@/lib/skills/dashboard-types";

// Server-only: imports the database. Client components must import from "@/lib/skills/dashboard-types".
export type { SettingsField, SkillDashboardItem, ToolSettingsGroup };
export { createSkillFormSchema } from "@/lib/skills/dashboard-types";

const toolSettingsBodySchema = z.record(z.string(), z.record(z.string(), z.unknown()));

export const patchSkillBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    enabled: z.boolean().optional(),
    instructions: z.string().trim().min(1).max(8000).optional(),
    tools: z.array(z.string()).optional(),
    toolSettings: toolSettingsBodySchema.optional(),
  })
  .refine(
    (body) =>
      body.name !== undefined ||
      body.enabled !== undefined ||
      body.instructions !== undefined ||
      body.tools !== undefined ||
      body.toolSettings !== undefined,
    {
      message: "Provide at least one of name, enabled, instructions, tools, or toolSettings",
    },
  );

export type PatchSkillBody = z.infer<typeof patchSkillBodySchema>;

function sameToolSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = new Set(a);
  for (const name of b) {
    if (!left.has(name)) return false;
  }
  return true;
}

function titleCaseKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function jsonTypeToFieldType(prop: Record<string, unknown>): SettingsField["type"] | null {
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

function resolveSettingsValues(
  defaults: Record<string, unknown>,
  schema: z.ZodType,
  stored: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const merged = { ...defaults, ...stored };
  const parsed = schema.safeParse(merged);
  if (parsed.success) {
    return parsed.data as Record<string, unknown>;
  }
  return { ...defaults };
}

function listAvailableToolsForDashboard(): Array<{ name: string; description: string }> {
  return listTools().map((t) => ({ name: t.name, description: t.description }));
}

function buildToolSettingsGroupsPayload(
  storedByKey: Record<string, Record<string, unknown>>,
): ToolSettingsGroup[] {
  return listToolSettingsGroups().map((meta) => ({
    key: meta.key,
    toolNames: meta.toolNames,
    fields: settingsFieldsFromZodSchema(meta.settingsSchema),
    values: resolveSettingsValues(meta.defaultSettings, meta.settingsSchema, storedByKey[meta.key]),
  }));
}

function recordToDashboardItem(
  skill: Awaited<ReturnType<typeof listSkillsFromDb>>[number],
  availableTools: Array<{ name: string; description: string }>,
): SkillDashboardItem {
  return {
    id: skill.id,
    name: skill.name,
    enabled: skill.enabled,
    isBuiltin: skill.isBuiltin,
    instructions: skill.instructions,
    tools: skill.tools,
    availableTools,
  };
}

export type SkillsDashboardPayload = {
  skills: SkillDashboardItem[];
  toolSettingsGroups: ToolSettingsGroup[];
};

export async function listSkillDashboardItems(): Promise<SkillsDashboardPayload> {
  ensureToolsRegistered();

  const rows = await listSkillsFromDb();
  const storedByKey = await getAllToolSettings();
  const availableTools = listAvailableToolsForDashboard();

  return {
    skills: rows.map((row) => recordToDashboardItem(row, availableTools)),
    toolSettingsGroups: buildToolSettingsGroupsPayload(storedByKey),
  };
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
}

function validateToolSettingsForSkill(
  tools: string[],
  toolSettings: Record<string, Record<string, unknown>> | undefined,
):
  | { ok: true; parsedByKey: Record<string, Record<string, unknown>> }
  | { ok: false; error: string; fieldErrors: Record<string, string[]> } {
  if (!toolSettings || Object.keys(toolSettings).length === 0) {
    return { ok: true, parsedByKey: {} };
  }

  const metas = listToolSettingsGroups();
  const selected = new Set(tools);
  const fieldErrors: Record<string, string[]> = {};
  const parsedByKey: Record<string, Record<string, unknown>> = {};

  for (const [key, settings] of Object.entries(toolSettings)) {
    const meta = metas.find((m) => m.key === key);
    if (!meta) {
      fieldErrors[`toolSettings.${key}`] = [`Unknown settings group: ${key}`];
      continue;
    }

    const hasSelectedTool = meta.toolNames.some((t) => selected.has(t));
    if (!hasSelectedTool) {
      fieldErrors[`toolSettings.${key}`] = ["Settings group is not used by any selected tool"];
      continue;
    }

    const merged = { ...meta.defaultSettings, ...settings };
    const parsed = meta.settingsSchema.safeParse(merged);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors as Record<string, string[]>;
      for (const [fieldKey, messages] of Object.entries(flat)) {
        if (messages?.length) {
          fieldErrors[`toolSettings.${key}.${fieldKey}`] = messages;
        }
      }
      continue;
    }

    parsedByKey[key] = parsed.data as Record<string, unknown>;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "Invalid tool settings", fieldErrors };
  }

  return { ok: true, parsedByKey };
}

export type SkillMutationResult = {
  skill: SkillDashboardItem;
  toolSettingsGroups: ToolSettingsGroup[];
};

export async function createSkillDashboardItem(
  input: z.infer<typeof createSkillFormSchema>,
): Promise<
  | { ok: true; skill: SkillDashboardItem; toolSettingsGroups: ToolSettingsGroup[] }
  | { ok: false; status: 400; error: string; fieldErrors: Record<string, string[]> }
> {
  ensureToolsRegistered();

  const parsed = createSkillFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: "Invalid request body",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const deduped = [...new Set(parsed.data.tools)];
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

  const settingsCheck = validateToolSettingsForSkill(deduped, parsed.data.toolSettings);
  if (!settingsCheck.ok) {
    return {
      ok: false,
      status: 400,
      error: settingsCheck.error,
      fieldErrors: settingsCheck.fieldErrors,
    };
  }

  const base = slugify(parsed.data.name) || "skill";
  const id = `${base}_${randomBytes(4).toString("hex")}`;

  await createSkill({
    id,
    name: parsed.data.name,
    enabled: true,
    instructions: parsed.data.instructions,
    tools: deduped,
  });

  for (const [key, settings] of Object.entries(settingsCheck.parsedByKey)) {
    await upsertToolSettings(key, settings);
  }

  const storedByKey = await getAllToolSettings();
  const availableTools = listAvailableToolsForDashboard();
  const row = await getSkillByIdFromDb(id);
  if (!row) {
    return { ok: false, status: 400, error: "Failed to create skill", fieldErrors: {} };
  }

  return {
    ok: true,
    skill: recordToDashboardItem(row, availableTools),
    toolSettingsGroups: buildToolSettingsGroupsPayload(storedByKey),
  };
}

export async function patchSkillDashboardItem(
  id: string,
  body: PatchSkillBody,
): Promise<
  | { ok: true; skill: SkillDashboardItem; toolSettingsGroups: ToolSettingsGroup[] }
  | { ok: false; status: 404 }
  | { ok: false; status: 400; error: string; fieldErrors: Record<string, string[]> }
> {
  ensureToolsRegistered();

  const existing = await getSkillByIdFromDb(id);
  if (!existing) {
    return { ok: false, status: 404 };
  }

  if (body.name !== undefined && existing.isBuiltin) {
    return {
      ok: false,
      status: 400,
      error: "Cannot rename built-in skill",
      fieldErrors: { name: ["Built-in skills cannot be renamed"] },
    };
  }

  let nextTools = existing.tools;
  let persistTools = false;
  if (body.tools !== undefined) {
    const deduped = [...new Set(body.tools)];
    if (existing.isBuiltin && !sameToolSet(deduped, existing.tools)) {
      return {
        ok: false,
        status: 400,
        error: "Built-in skill tools cannot be changed",
        fieldErrors: { tools: ["Built-in skill tools cannot be changed"] },
      };
    }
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
    persistTools = !existing.isBuiltin;
  }

  const settingsCheck = validateToolSettingsForSkill(nextTools, body.toolSettings);
  if (!settingsCheck.ok) {
    return {
      ok: false,
      status: 400,
      error: settingsCheck.error,
      fieldErrors: settingsCheck.fieldErrors,
    };
  }

  try {
    await upsertSkillState(id, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
      ...(body.instructions !== undefined ? { instructions: body.instructions } : {}),
      ...(persistTools ? { tools: nextTools } : {}),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: 400,
      error: message,
      fieldErrors: {},
    };
  }

  for (const [key, settings] of Object.entries(settingsCheck.parsedByKey)) {
    await upsertToolSettings(key, settings);
  }

  const storedByKey = await getAllToolSettings();
  const availableTools = listAvailableToolsForDashboard();
  const row = await getSkillByIdFromDb(id);
  if (!row) {
    return { ok: false, status: 404 };
  }

  return {
    ok: true,
    skill: recordToDashboardItem(row, availableTools),
    toolSettingsGroups: buildToolSettingsGroupsPayload(storedByKey),
  };
}

export async function removeSkillDashboardItem(
  id: string,
): Promise<{ ok: true } | { ok: false; status: 404 | 403 }> {
  const result = await deleteSkill(id);
  if (!result.ok) {
    if (result.reason === "not_found") return { ok: false, status: 404 };
    return { ok: false, status: 403 };
  }
  return { ok: true };
}