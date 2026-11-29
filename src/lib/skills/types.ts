import { tool, type Tool } from "ai";
import type { z } from "zod";

import type { HandoverReason } from "@/lib/db/schema";

export type HandoverIntent = {
  reason: HandoverReason;
  summary: string;
  fallbackFinalMessage: string;
  ownerId: string | null;
  ownerName: string | null;
};

export type TurnContext = {
  locationId: string;
  contactId: string;
  conversationId: string;
  runId: string;
  now: Date;
  onHandover?: (intent: HandoverIntent) => void;
};

export type ToolExecuteContext = {
  context: unknown;
  turn: TurnContext;
};

export type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  contextSchema?: z.ZodType;
  execute: (input: unknown, ctx: ToolExecuteContext) => Promise<unknown>;
  toModelOutput?: (output: unknown) => unknown;
  /** Tool names that must already have a tool-result in message history for this turn. */
  requires?: string[];
  /** When true, no further tools are offered after this tool runs successfully in the same turn. */
  terminal?: boolean;
};

export type SkillDefinition = {
  id: string;
  name: string;
  description: string;
  tools: string[];
  settingsSchema: z.ZodType;
  defaultSettings: Record<string, unknown>;
  defaultEnabled: boolean;
  instructions: (
    settings: Record<string, unknown>,
    turn: TurnContext,
  ) => string | Promise<string>;
  /** When set, supplies the business timezone for the datetime prompt block. */
  resolveTimezone?: (
    settings: Record<string, unknown>,
    turn: TurnContext,
  ) => string | Promise<string | undefined>;
  buildToolContext: (
    toolName: string,
    settings: Record<string, unknown>,
    turn: TurnContext,
  ) => Record<string, unknown> | Promise<Record<string, unknown>>;
};

export function toolDefinitionToAiSdk(
  def: ToolDefinition,
  sdkExecute: (input: unknown, options: { context: unknown }) => Promise<unknown>,
): Tool {
  const base = {
    description: def.description,
    inputSchema: def.inputSchema,
    execute: sdkExecute,
  };

  const withContext = def.contextSchema ? { ...base, contextSchema: def.contextSchema } : base;

  if (!def.toModelOutput) {
    return tool(withContext as unknown as Parameters<typeof tool>[0]);
  }

  return tool({
    ...withContext,
    toModelOutput: ({ output }: { output: unknown }) => def.toModelOutput!(output),
  } as unknown as Parameters<typeof tool>[0]);
}