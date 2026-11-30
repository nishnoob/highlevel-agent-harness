import { z } from "zod";

// Client-safe: no server or database imports in this file.

export type SettingsField = {
  key: string;
  label: string;
  type: "string" | "number" | "boolean" | "enum";
  options?: string[];
  min?: number;
  max?: number;
  ui?: "calendar" | "user";
  description?: string;
  optional?: boolean;
};

export type ToolSettingsGroup = {
  key: string;
  toolNames: string[];
  fields: SettingsField[];
  values: Record<string, unknown>;
};

export type SkillDashboardItem = {
  id: string;
  name: string;
  enabled: boolean;
  isBuiltin: boolean;
  instructions: string;
  tools: string[];
  availableTools: Array<{ name: string; description: string }>;
};

const toolSettingsShape = z.record(z.string(), z.record(z.string(), z.unknown()));

export const skillFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120, "Max 120 characters").optional(),
  instructions: z
    .string()
    .trim()
    .min(1, "Instructions are required")
    .max(8000, "Max 8000 characters"),
  tools: z.array(z.string()),
  toolSettings: toolSettingsShape,
});

export type SkillFormValues = z.infer<typeof skillFormSchema>;

export const createSkillFormSchema = skillFormSchema.extend({
  name: z.string().trim().min(1, "Name is required").max(120, "Max 120 characters"),
});

export type CreateSkillFormValues = z.infer<typeof createSkillFormSchema>;

/** @deprecated use SkillFormValues */
export type SkillTextFormValues = SkillFormValues;

export function buildSettingsFormSchema(fields: SettingsField[]) {
  const shape: Record<string, z.ZodType> = {};

  for (const field of fields) {
    let base: z.ZodType;
    switch (field.type) {
      case "string":
        base = z.string();
        break;
      case "number": {
        let n = z.number();
        if (field.min !== undefined) n = n.min(field.min);
        if (field.max !== undefined) n = n.max(field.max);
        base = n;
        break;
      }
      case "boolean":
        base = z.boolean();
        break;
      case "enum":
        if (field.options && field.options.length > 0) {
          base = z.enum(field.options as [string, ...string[]]);
        } else {
          base = z.string();
        }
        break;
      default:
        base = z.unknown();
    }

    if (field.optional) {
      shape[field.key] = base.optional();
    } else {
      shape[field.key] = base;
    }
  }

  return z.object(shape);
}

export function toolSettingsRecordFromGroups(groups: ToolSettingsGroup[]): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const group of groups) {
    out[group.key] = { ...group.values };
  }
  return out;
}

export function groupKeyForTool(toolName: string, groups: ToolSettingsGroup[]): string | null {
  for (const group of groups) {
    if (group.toolNames.includes(toolName)) return group.key;
  }
  return null;
}

export function primaryToolForGroup(group: ToolSettingsGroup, selectedTools: string[]): string | null {
  const selected = group.toolNames.filter((t) => selectedTools.includes(t)).sort();
  return selected[0] ?? null;
}