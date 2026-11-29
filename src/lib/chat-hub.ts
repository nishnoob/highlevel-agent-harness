import type { LLMProviderId } from "@/lib/llm/catalog";
import type { AgentErrorCode } from "@/lib/llm/errors";

export type ChatHubErrorCode = AgentErrorCode | "highlevel_send_failed";

export type ChatHubEvent =
  | {
      type: "user.message";
      messageId: string;
      body: string;
      dateAdded: string;
    }
  | {
      type: "agent.start";
      streamId: string;
      provider: LLMProviderId;
      model: string;
    }
  | {
      type: "agent.delta";
      streamId: string;
      delta: string;
    }
  | {
      type: "agent.done";
      streamId: string;
      messageId: string;
      body: string;
      dateAdded: string;
    }
  | {
      type: "agent.error";
      streamId: string;
      code: ChatHubErrorCode;
      message: string;
      isRetryable: boolean;
    }
  | {
      type: "agent.superseded";
      streamId: string;
    };

type Listener = (event: ChatHubEvent) => void;

const g = globalThis as unknown as { __chatHub?: Map<string, Set<Listener>> };
const listenersByContact = (g.__chatHub ??= new Map<string, Set<Listener>>());

export function subscribe(contactId: string, listener: Listener) {
  let set = listenersByContact.get(contactId);
  if (!set) {
    set = new Set();
    listenersByContact.set(contactId, set);
  }
  set.add(listener);
  return () => {
    set!.delete(listener);
    if (set!.size === 0) listenersByContact.delete(contactId);
  };
}

export function publish(contactId: string, event: ChatHubEvent) {
  const set = listenersByContact.get(contactId);
  if (!set) return;
  for (const listener of set) listener(event);
}
