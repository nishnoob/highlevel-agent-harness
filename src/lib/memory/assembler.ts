import type { ModelMessage } from "ai";

import { getLatestTraceForConversation } from "@/lib/db/traces";
import { getConversationMessages, type ChatHistoryMessage } from "@/lib/highlevel";
import type { TurnTrigger, WindowMessage } from "@/lib/trace-types";
import { WINDOW_LIMIT } from "@/lib/trace-types";

export function chatHistoryToWindow(messages: ChatHistoryMessage[]): WindowMessage[] {
  return messages.map((m) => ({
    id: m.id,
    role: m.role,
    body: m.body,
    dateAdded: m.dateAdded,
  }));
}

function dedupeWindow(messages: WindowMessage[]): WindowMessage[] {
  const seen = new Set<string>();
  const out: WindowMessage[] = [];
  for (const msg of messages) {
    if (seen.has(msg.id)) continue;
    seen.add(msg.id);
    out.push(msg);
  }
  return out;
}

function trimWindow(messages: WindowMessage[]): WindowMessage[] {
  if (messages.length <= WINDOW_LIMIT) return messages;
  return messages.slice(-WINDOW_LIMIT);
}

function rollForwardFromTrace(
  base: WindowMessage[],
  priorTrigger: TurnTrigger,
  priorReply: { id: string; body: string } | null,
  currentTrigger: TurnTrigger,
): WindowMessage[] {
  const rolled: WindowMessage[] = [
    ...base,
    {
      id: priorTrigger.id,
      role: "user",
      body: priorTrigger.body,
      dateAdded: priorTrigger.dateAdded,
    },
  ];
  if (priorReply) {
    rolled.push({
      id: priorReply.id,
      role: "agent",
      body: priorReply.body,
      dateAdded: new Date().toISOString(),
    });
  }
  if (!rolled.some((m) => m.id === currentTrigger.id)) {
    rolled.push({
      id: currentTrigger.id,
      role: "user",
      body: currentTrigger.body,
      dateAdded: currentTrigger.dateAdded,
    });
  }
  return trimWindow(dedupeWindow(rolled));
}

export function normalizeHistoryToModelMessages(
  history: WindowMessage[],
  trigger: TurnTrigger,
): ModelMessage[] {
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
  /** Messages before the current trigger (stored on turn_traces.window_messages). */
  historyWindow: WindowMessage[];
  messages: ModelMessage[];
  source: "trace" | "highlevel";
  timings: { contextMs: number };
};

function historyBeforeCurrentTrigger(full: WindowMessage[], trigger: TurnTrigger): WindowMessage[] {
  const copy = [...full];
  const last = copy[copy.length - 1];
  if (last?.id === trigger.id && last.role === "user") {
    copy.pop();
  }
  return copy;
}

export async function assembleTurnContext(params: {
  locationId: string;
  conversationId: string;
  trigger: TurnTrigger;
}): Promise<AssembleTurnContextResult> {
  const { locationId, conversationId, trigger } = params;
  const t0 = performance.now();

  const latest = await getLatestTraceForConversation(conversationId, trigger.id);
  let windowMessages: WindowMessage[];
  let source: "trace" | "highlevel";

  if (latest) {
    const priorTrigger = latest.trigger;
    const priorReply = latest.reply;
    const base = latest.windowMessages as WindowMessage[];
    windowMessages = rollForwardFromTrace(base, priorTrigger, priorReply, trigger);
    source = "trace";
  } else {
    const result = await getConversationMessages(locationId, conversationId, WINDOW_LIMIT);
    if ("error" in result) {
      windowMessages = [
        {
          id: trigger.id,
          role: "user",
          body: trigger.body,
          dateAdded: trigger.dateAdded,
        },
      ];
      source = "highlevel";
    } else {
      let fromApi = chatHistoryToWindow(result.messages);
      if (!fromApi.some((m) => m.id === trigger.id)) {
        fromApi = [
          ...fromApi,
          {
            id: trigger.id,
            role: "user",
            body: trigger.body,
            dateAdded: trigger.dateAdded,
          },
        ];
      }
      windowMessages = trimWindow(dedupeWindow(fromApi));
      source = "highlevel";
    }
  }

  const messages = normalizeHistoryToModelMessages(windowMessages, trigger);
  const contextMs = Math.round(performance.now() - t0);
  console.log(
    `[context] conv=${conversationId} source=${source} window=${windowMessages.length} msgs=${messages.length} ms=${contextMs}`,
  );

  return {
    historyWindow: historyBeforeCurrentTrigger(windowMessages, trigger),
    messages,
    source,
    timings: { contextMs },
  };
}