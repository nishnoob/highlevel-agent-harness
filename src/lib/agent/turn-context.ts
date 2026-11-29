import { tryClaimWebhookEvent } from "@/lib/db/webhooks";

type ActiveTurnState = {
  streamId: string;
  controller: AbortController;
};

const g = globalThis as unknown as {
  __activeTurnsByContact?: Map<string, ActiveTurnState>;
};

const activeTurns = (g.__activeTurnsByContact ??= new Map<string, ActiveTurnState>());

// Returns false if this key has already been processed (duplicate HighLevel retry).
export async function claimWebhookEvent(dedupeKey: string): Promise<boolean> {
  return tryClaimWebhookEvent(dedupeKey);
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