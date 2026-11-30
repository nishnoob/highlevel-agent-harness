import { z } from "zod";

import { getLocationCustomFields, updateContact } from "@/lib/crm/contacts";
import { registerTool } from "@/lib/skills/tool-registry";
import type { ToolDefinition, TurnContext } from "@/lib/skills/types";

function buildContactContext(_settings: Record<string, unknown>, turn: TurnContext): Record<string, unknown> {
  return {
    locationId: turn.locationId,
    contactId: turn.contactId,
  };
}

const inputSchema = z
  .object({
    firstName: z.string().min(1).optional(),
    lastName: z.string().min(1).optional(),
    email: z.email().optional(),
    phone: z.string().min(1).optional(),
    budget: z.string().min(1).optional(),
    preferredTime: z.string().min(1).optional(),
  })
  .refine(
    (v) =>
      v.firstName !== undefined ||
      v.lastName !== undefined ||
      v.email !== undefined ||
      v.phone !== undefined ||
      v.budget !== undefined ||
      v.preferredTime !== undefined,
    { message: "provide at least one field to update" },
  );

const contextSchema = z.object({
  locationId: z.string(),
  contactId: z.string(),
});

function normalizeFieldToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findCustomField(
  fields: Array<{ id: string; name: string; fieldKey: string }>,
  matchers: string[],
): { id: string; name: string; fieldKey: string } | undefined {
  return fields.find((f) => {
    const key = normalizeFieldToken(f.fieldKey);
    const name = normalizeFieldToken(f.name);
    return matchers.some((m) => key.includes(m) || name.includes(m));
  });
}

async function execute(
  input: z.infer<typeof inputSchema>,
  ctx: { context: unknown },
): Promise<unknown> {
  const context = contextSchema.safeParse(ctx.context);
  if (!context.success) {
    return { status: "error", message: "invalid tool context" };
  }
  const { locationId, contactId } = context.data;

  const patch: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    customFields?: Array<{ id: string; fieldValue: string }>;
  } = {};
  const updated: string[] = [];
  const skipped: Array<{ field: string; reason: string }> = [];

  if (input.firstName !== undefined) {
    patch.firstName = input.firstName;
    updated.push("firstName");
  }
  if (input.lastName !== undefined) {
    patch.lastName = input.lastName;
    updated.push("lastName");
  }
  if (input.email !== undefined) {
    patch.email = input.email;
    updated.push("email");
  }
  if (input.phone !== undefined) {
    patch.phone = input.phone;
    updated.push("phone");
  }

  const needsCustom = input.budget !== undefined || input.preferredTime !== undefined;
  let customFields: Array<{ id: string; name: string; fieldKey: string }> = [];

  if (needsCustom) {
    const fieldsResult = await getLocationCustomFields(locationId);
    if ("error" in fieldsResult) {
      return { status: "error", message: fieldsResult.error };
    }
    customFields = fieldsResult.fields;
  }

  const customValues: Array<{ id: string; fieldValue: string }> = [];

  if (input.budget !== undefined) {
    const field = findCustomField(customFields, ["budget"]);
    if (!field) {
      skipped.push({ field: "budget", reason: "custom field not found" });
    } else {
      customValues.push({ id: field.id, fieldValue: input.budget });
      updated.push("budget");
    }
  }

  if (input.preferredTime !== undefined) {
    const field = findCustomField(customFields, [
      "preferredtime",
      "preferredpickuptime",
    ]);
    if (!field) {
      skipped.push({ field: "preferredTime", reason: "custom field not found" });
    } else {
      customValues.push({ id: field.id, fieldValue: input.preferredTime });
      updated.push("preferredTime");
    }
  }

  if (customValues.length > 0) {
    patch.customFields = customValues;
  }

  if (updated.length === 0) {
    return { status: "partial", updated: [], skipped };
  }

  const hasStandard =
    patch.firstName !== undefined ||
    patch.lastName !== undefined ||
    patch.email !== undefined ||
    patch.phone !== undefined ||
    (patch.customFields?.length ?? 0) > 0;

  if (hasStandard) {
    const result = await updateContact(locationId, contactId, patch);
    if ("error" in result) {
      return { status: "error", message: result.error };
    }
  }

  if (skipped.length > 0) {
    return { status: "partial", updated, skipped };
  }
  return { status: "updated", updated };
}

const def: ToolDefinition = {
  name: "update_contact_field",
  description:
    "Save customer-provided contact details to the CRM (name, email, phone, budget, preferred time). " +
    "Only call when the customer has actually shared that information about themselves—not for hypotheticals, guesses, or rhetorical mentions. " +
    "Ask for missing email politely when they want to book and none is on file.",
  inputSchema,
  contextSchema,
  buildContext: buildContactContext,
  execute: async (input, ctx) => execute(inputSchema.parse(input), ctx),
};

export function registerUpdateContactFieldTool(): void {
  registerTool(def);
}