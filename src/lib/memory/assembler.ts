import type { AssistantModelMessage, ModelMessage, UserModelMessage } from "ai";

import { getMessageById, getWindowUpTo } from "@/lib/db/messages";
import { log } from "@/lib/logger";
import { WINDOW_LIMIT, type TurnTrigger, type WindowMessage } from "@/lib/memory/types";

export function storedSenderToRole(sender: "customer" | "agent"): WindowMessage["role"] {
  return sender === "customer" ? "user" : "agent";
}

function isPlainTextModelMessage(msg: ModelMessage): msg is UserModelMessage | AssistantModelMessage {
  return (msg.role === "user" || msg.role === "assistant") && typeof msg.content === "string";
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

  const flat: ModelMessage[] = [];

  for (const item of withTrigger) {
    if (item.role === "agent" && item.parts && item.parts.length > 0) {
      flat.push(...item.parts);
      continue;
    }
    const text = item.body.trim();
    if (!text) continue;
    const mappedRole = item.role === "user" ? "user" : "assistant";
    flat.push({ role: mappedRole, content: text });
  }

  const coalesced: ModelMessage[] = [];

  for (const msg of flat) {
    if (!isPlainTextModelMessage(msg)) {
      coalesced.push(msg);
      continue;
    }
    const prev = coalesced[coalesced.length - 1];
    if (prev && isPlainTextModelMessage(prev) && prev.role === msg.role) {
      prev.content = `${prev.content}\n\n${msg.content}`;
    } else if (msg.role === "user") {
      coalesced.push({ role: "user", content: msg.content });
    } else {
      coalesced.push({ role: "assistant", content: msg.content });
    }
  }

  while (coalesced.length > 0 && coalesced[0]!.role !== "user") {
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
    parts: m.sender === "agent" ? m.parts : null,
  }));

  const messages = normalizeHistoryToModelMessages(windowMessages, trigger);
  const windowMessageIds = windowMessages.map((m) => m.id);
  const contextMs = Math.round(performance.now() - t0);

  log.info("context", "window assembled", {
    ...(runId ? { runId } : {}),
    conv: conversationId,
    msgs: messages.length,
    ms: contextMs,
  });
  log.debug("context", "window assembled", {
    ...(runId ? { runId } : {}),
    conv: conversationId,
    msgs: messages.length,
    ms: contextMs,
    windowIds: windowMessageIds.join(","),
  });

  return {
    messages,
    windowMessageIds,
    windowSize: windowMessages.length,
    timings: { contextMs },
  };
}