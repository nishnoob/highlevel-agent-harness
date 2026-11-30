import { z } from "zod";

import { HANDOVER_REASONS } from "@/lib/db/schema";
import { addContactTags, updateContact } from "@/lib/crm/contacts";
import { listLocationUsers } from "@/lib/crm/users";
import { log } from "@/lib/logger";
import { registerTool } from "@/lib/skills/tool-registry";
import type { ToolDefinition, ToolExecuteContext, TurnContext } from "@/lib/skills/types";

const handoverSettingsSchema = z.object({
  tag: z
    .string()
    .trim()
    .default("human-handover")
    .describe("Tag added to the HighLevel contact on handover (leave blank to skip)."),
  assignedUserId: z
    .string()
    .default("")
    .meta({ ui: "user" })
    .describe("Default HighLevel team member assigned as contact owner on handover."),
  fallbackFinalMessage: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .default(
      "I'm connecting you with a team member who can help from here. Someone from our team will follow up with you shortly.",
    )
    .describe("Fallback closing message sent if the model fails to generate one after triggering handover."),
});

const handoverSettingsDefaults = handoverSettingsSchema.parse({}) as Record<string, unknown>;

function buildHandoverContext(settings: Record<string, unknown>, turn: TurnContext): Record<string, unknown> {
  const parsed = handoverSettingsSchema.parse({ ...handoverSettingsDefaults, ...settings });
  return {
    locationId: turn.locationId,
    contactId: turn.contactId,
    tag: parsed.tag,
    assignedUserId: parsed.assignedUserId,
    fallbackFinalMessage: parsed.fallbackFinalMessage,
  };
}

const inputSchema = z.object({
  reason: z.enum(HANDOVER_REASONS),
  summary: z.string().trim().min(1).max(300),
});

const contextSchema = z.object({
  locationId: z.string(),
  contactId: z.string(),
  tag: z.string(),
  assignedUserId: z.string(),
  fallbackFinalMessage: z.string().min(1),
});

async function lookupOwnerName(locationId: string, ownerId: string): Promise<string | null> {
  const result = await listLocationUsers(locationId);
  if ("error" in result) {
    log.warn("handover", "listLocationUsers failed", { locationId, error: result.error });
    return null;
  }
  return result.users.find((u) => u.id === ownerId)?.name ?? null;
}

async function execute(input: z.infer<typeof inputSchema>, ctx: ToolExecuteContext): Promise<unknown> {
  const context = contextSchema.safeParse(ctx.context);
  if (!context.success) {
    return { status: "error", message: "invalid tool context" };
  }

  const { locationId, contactId, tag, assignedUserId, fallbackFinalMessage } = context.data;
  let tagAdded = false;
  let ownerAssigned = false;
  let ownerName: string | null = null;

  const tagName = tag.trim();
  if (tagName.length > 0) {
    const tagResult = await addContactTags(locationId, contactId, [tagName]);
    if ("error" in tagResult) {
      log.warn("handover", "addContactTags failed", { contactId, error: tagResult.error });
    } else {
      tagAdded = true;
    }
  }

  const ownerId = assignedUserId.trim();
  if (ownerId.length > 0) {
    const ownerResult = await updateContact(locationId, contactId, { assignedTo: ownerId });
    if ("error" in ownerResult) {
      log.warn("handover", "updateContact assignedTo failed", { contactId, error: ownerResult.error });
    } else {
      ownerAssigned = true;
      ownerName = await lookupOwnerName(locationId, ownerId);
    }
  }

  ctx.turn.onHandover?.({
    reason: input.reason,
    summary: input.summary,
    fallbackFinalMessage,
    ownerId: ownerAssigned ? ownerId : null,
    ownerName,
  });

  return {
    status: "handed_over",
    reason: input.reason,
    tagAdded,
    ownerAssigned,
    instruction:
      "Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.",
  };
}

const def: ToolDefinition = {
  name: "handover_to_human",
  terminal: true,
  description:
    "Transfer the conversation to a human: tag the contact, assign the configured owner, and end bot handling for this chat. Call when the customer asks for a person, is frustrated, or needs help outside your scope.",
  inputSchema,
  contextSchema,
  settingsSchema: handoverSettingsSchema,
  defaultSettings: handoverSettingsDefaults,
  buildContext: buildHandoverContext,
  execute: (input, ctx) => execute(inputSchema.parse(input), ctx),
};

export function registerHandoverToHumanTool(): void {
  registerTool(def);
}