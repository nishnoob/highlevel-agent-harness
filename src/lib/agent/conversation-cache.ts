import { getConversationMessages, type ChatHistoryMessage } from "@/lib/highlevel";

export const WINDOW_LIMIT = 20;
const MAX_CONVERSATIONS = 200;

type CacheEntry = {
  messages: ChatHistoryMessage[];
  hydrating?: Promise<boolean>;
};

const g = globalThis as unknown as {
  __conversationCache?: Map<string, CacheEntry>;
};

const cache = (g.__conversationCache ??= new Map<string, CacheEntry>());

function touchConversation(conversationId: string) {
  const entry = cache.get(conversationId);
  if (!entry) return;
  cache.delete(conversationId);
  cache.set(conversationId, entry);
}

function evictIfNeeded() {
  while (cache.size > MAX_CONVERSATIONS) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

function trimWindow(messages: ChatHistoryMessage[]) {
  if (messages.length <= WINDOW_LIMIT) return messages;
  return messages.slice(-WINDOW_LIMIT);
}

export function getCachedWindow(conversationId: string): ChatHistoryMessage[] | null {
  const entry = cache.get(conversationId);
  if (!entry || entry.hydrating) return null;
  touchConversation(conversationId);
  return [...entry.messages];
}

export async function ensureConversationHydrated(locationId: string, conversationId: string): Promise<boolean> {
  const existing = cache.get(conversationId);
  if (existing && !existing.hydrating) {
    touchConversation(conversationId);
    return true;
  }
  if (existing?.hydrating) {
    return existing.hydrating;
  }

  const hydrating = (async () => {
    const result = await getConversationMessages(locationId, conversationId, WINDOW_LIMIT);
    if ("error" in result) {
      console.warn(`[conversation-cache] cold hydrate failed conv=${conversationId}: ${result.error}`);
      cache.delete(conversationId);
      return false;
    }
    const messages = trimWindow(result.messages);
    cache.set(conversationId, { messages });
    touchConversation(conversationId);
    evictIfNeeded();
    console.log(`[context] conv=${conversationId} source=cold-get hydrated=${messages.length}`);
    return true;
  })();

  cache.set(conversationId, { messages: [], hydrating });
  const ok = await hydrating;
  const entry = cache.get(conversationId);
  if (entry) {
    delete entry.hydrating;
  }
  return ok;
}

export function appendInboundToCache(
  conversationId: string,
  msg: { messageId: string; body: string; dateAdded: string },
): void {
  let entry = cache.get(conversationId);
  if (!entry || entry.hydrating) {
    return;
  }

  if (entry.messages.some((m) => m.id === msg.messageId)) {
    return;
  }

  entry.messages.push({
    id: msg.messageId,
    role: "user",
    body: msg.body,
    dateAdded: msg.dateAdded,
  });
  entry.messages = trimWindow(entry.messages);
  touchConversation(conversationId);
}

export function appendAgentReplyToCache(
  conversationId: string,
  msg: { id: string; body: string; dateAdded: string },
): void {
  const entry = cache.get(conversationId);
  if (!entry || entry.hydrating) {
    return;
  }

  if (entry.messages.some((m) => m.id === msg.id)) {
    return;
  }

  entry.messages.push({
    id: msg.id,
    role: "agent",
    body: msg.body,
    dateAdded: msg.dateAdded,
  });
  entry.messages = trimWindow(entry.messages);
  touchConversation(conversationId);
}