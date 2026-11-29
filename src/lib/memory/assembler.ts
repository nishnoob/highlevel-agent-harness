import type { ModelMessage } from "ai";

import { getMessageById, getWindowUpTo } from "@/lib/db/messages";
import { WINDOW_LIMIT, type TurnTrigger, type WindowMessage } from "@/lib/memory/types";

export function storedSenderToRole(sender: "customer" | "agent"): WindowMessage["role"] {
  return sender === "customer" ? "user" : "agent";
}

export function normalizeHistoryToModelMessages(history: WindowMessage[], trigger: TurnTrigger): ModelMessage[] {
  const withTrigger = history.some((m) => m.id === trigger.id)
    ? history
    : [
        ...history,
        {
          id: trigger.id,
          role: "user" as const,
          body: trigger.body,
          dateAdded: trigger.dateAdded,
        },
      ];

  const coalesced: Array<{ role: "user" | "assistant"; content: string }> = [];

  for (const item of withTrigger) {
    const text = item.body.trim();
    if (!text) continue;
    const mappedRole = item.role === "user" ? "user" : "assistant";
    const prev = coalesced[coalesced.length - 1];
    if (prev && prev.role === mappedRole) {
      prev.content = `${prev.content}\n\n${text}`;
    } else {
      coalesced.push({ role: mappedRole, content: text });
    }
  }

  while (coalesced.length > 0 && coalesced[0]?.role !== "user") {
    coalesced.shift();
  }

  if (coalesced.length === 0) {
    return [{ role: "user", content: trigger.body }];
  }

  return coalesced;
}

export type AssembleTurnContextResult = {
  messages: ModelMessage[];
  windowMessageIds: string[];
  windowSize: number;
  timings: { contextMs: number };
};

export async function assembleTurnContext(params: {
  conversationId: string;
  trigger: TurnTrigger;
  runId?: string;
}): Promise<AssembleTurnContextResult> {
  const { conversationId, trigger, runId } = params;
  const t0 = performance.now();

  const triggerRow = await getMessageById(trigger.id);
  const cutoffDate = triggerRow?.dateAdded ?? new Date(trigger.dateAdded);
  const cutoffId = trigger.id;

  const stored = await getWindowUpTo(conversationId, cutoffDate, cutoffId, WINDOW_LIMIT);

  const windowMessages: WindowMessage[] = stored.map((m) => ({
    id: m.id,
    role: storedSenderToRole(m.sender),
    body: m.body,
    dateAdded: m.dateAdded.toISOString(),
  }));

  const messages = normalizeHistoryToModelMessages(windowMessages, trigger);
  const windowMessageIds = windowMessages.map((m) => m.id);
  const contextMs = Math.round(performance.now() - t0);

  console.log(
    `[context] ${runId ? `run=${runId} ` : ""}conv=${conversationId} window=[${windowMessageIds.join(",")}] msgs=${messages.length} ms=${contextMs}`,
  );

  return {
    messages,
    windowMessageIds,
    windowSize: windowMessages.length,
    timings: { contextMs },
  };
}