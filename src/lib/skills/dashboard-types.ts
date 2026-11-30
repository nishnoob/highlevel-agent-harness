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

export type SkillDashboardItem = {
  id: string;
  name: string;
  enabled: boolean;
  settings: Record<string, unknown>;
  settingsFields: SettingsField[];
  summary: string;
  instructions: string;
  tools: string[];
  availableTools: Array<{ name: string; description: string }>;
};

export const skillTextFormSchema = z.object({
  summary: z.string().trim().min(1, "Summary is required").max(200, "Max 200 characters"),
  instructions: z
    .string()
    .trim()
    .min(1, "Instructions are required")
    .max(8000, "Max 8000 characters"),
  tools: z.array(z.string()),
});

export type SkillTextFormValues = z.infer<typeof skillTextFormSchema>;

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
