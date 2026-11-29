import type { ModelMessage } from "ai";

import { getCachedWindow } from "@/lib/agent/conversation-cache";
import { findConversationId, type ChatHistoryMessage } from "@/lib/highlevel";

const MAX_DEDUPE_KEYS = 1000;

type ActiveTurnState = {
  streamId: string;
  controller: AbortController;
};

const g = globalThis as unknown as {
  __processedWebhookKeys?: Set<string>;
  __activeTurnsByContact?: Map<string, ActiveTurnState>;
};

const processedKeys = (g.__processedWebhookKeys ??= new Set<string>());
const activeTurns = (g.__activeTurnsByContact ??= new Map<string, ActiveTurnState>());

// Returns false if this key has already been processed (duplicate HighLevel retry).
export function claimWebhookEvent(dedupeKey: string): boolean {
  if (processedKeys.has(dedupeKey)) {
    return false;
  }
  processedKeys.add(dedupeKey);
  if (processedKeys.size > MAX_DEDUPE_KEYS) {
    const oldest = processedKeys.values().next().value;
    if (oldest) processedKeys.delete(oldest);
  }
  return true;
}

// Aborts any in-flight generation for the same contact so double-texts don't interleave replies.
export function beginContactTurn(contactId: string, triggerMessageId: string) {
  const existing = activeTurns.get(contactId);
  if (existing) {
    existing.controller.abort(new DOMException("Superseded by newer inbound message", "AbortError"));
  }

  const controller = new AbortController();
  const streamId = `stream-${triggerMessageId}-${Date.now()}`;
  activeTurns.set(contactId, { streamId, controller });

  return {
    streamId,
    signal: controller.signal,
    release() {
      const current = activeTurns.get(contactId);
      if (current?.streamId === streamId) {
        activeTurns.delete(contactId);
      }
    },
  };
}

export function normalizeHistoryToModelMessages(
  history: ChatHistoryMessage[],
  trigger: { messageId: string; body: string; dateAdded: string },
): ModelMessage[] {
  const withTrigger = history.some((m) => m.id === trigger.messageId)
    ? history
    : [
        ...history,
        {
          id: trigger.messageId,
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

  // Strict chat APIs (Anthropic, Gemini) require the conversation to begin with a user turn.
  while (coalesced.length > 0 && coalesced[0]?.role !== "user") {
    coalesced.shift();
  }

  if (coalesced.length === 0) {
    return [{ role: "user", content: trigger.body }];
  }

  return coalesced;
}

export async function assembleTurnMessages(params: {
  locationId: string;
  contactId: string;
  conversationId?: string;
  trigger: { messageId: string; body: string; dateAdded: string };
}): Promise<ModelMessage[]> {
  const { locationId, contactId, trigger } = params;
  let conversationId = params.conversationId;
  const t0 = performance.now();

  if (!conversationId) {
    const found = await findConversationId(locationId, contactId);
    if (!("error" in found) && found.conversationId) {
      conversationId = found.conversationId;
    }
  }

  if (!conversationId) {
    console.log(`[context] conv=n/a source=single-turn msgs=1 ms=${Math.round(performance.now() - t0)}`);
    return [{ role: "user", content: trigger.body }];
  }

  const window = getCachedWindow(conversationId);
  if (window === null) {
    console.warn(`[turn-context] falling back to single-turn prompt (no warm window conv=${conversationId})`);
    console.log(
      `[context] conv=${conversationId} source=hydrate-failed msgs=1 ms=${Math.round(performance.now() - t0)}`,
    );
    return [{ role: "user", content: trigger.body }];
  }

  const modelMessages = normalizeHistoryToModelMessages(window, trigger);
  console.log(
    `[context] conv=${conversationId} source=cache-hit msgs=${modelMessages.length} ms=${Math.round(performance.now() - t0)}`,
  );
  return modelMessages;
}