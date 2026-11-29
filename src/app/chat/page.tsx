"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Settings2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { ChatSkeleton } from "@/components/chat/chat-skeleton";
import { MessageBubble, type ChatBubbleMessage } from "@/components/chat/message-bubble";
import { TypingIndicator } from "@/components/chat/typing-indicator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import type { ChatHubErrorCode, ChatHubEvent } from "@/lib/chat-hub";
import { sessionSchema } from "@/lib/chat-schemas";

const CONTACT_STORAGE_KEY = "highlevel-chat-contact-id";
const ECHO_TIMEOUT_MS = 20_000;

type SessionValues = z.infer<typeof sessionSchema>;

type AgentErrorBanner = {
  code: ChatHubErrorCode | "echo_timeout";
  message: string;
};

const CONFIG_FIXABLE_CODES = new Set<string>(["missing_api_key", "auth_error", "model_not_found", "quota_exceeded"]);

function upsertUserEcho(list: ChatBubbleMessage[], incoming: { id: string; body: string }): ChatBubbleMessage[] {
  let matchedPending = false;
  const withoutOnePending = list.filter((m) => {
    if (!matchedPending && m.pending && m.role === "user" && m.body === incoming.body) {
      matchedPending = true;
      return false;
    }
    return true;
  });

  const existingIdx = withoutOnePending.findIndex((m) => m.id === incoming.id);
  if (existingIdx >= 0) {
    const next = [...withoutOnePending];
    next[existingIdx] = { ...next[existingIdx], body: incoming.body, pending: false };
    return next;
  }

  return [...withoutOnePending, { id: incoming.id, role: "user", body: incoming.body, pending: false }];
}

function appendAgentDelta(list: ChatBubbleMessage[], streamId: string, delta: string): ChatBubbleMessage[] {
  const idx = list.findIndex((m) => m.id === streamId);
  if (idx >= 0) {
    const next = [...list];
    next[idx] = {
      ...next[idx],
      body: next[idx].body + delta,
      streaming: true,
      pending: false,
    };
    return next;
  }

  return [
    ...list,
    {
      id: streamId,
      role: "agent",
      body: delta,
      pending: false,
      streaming: true,
    },
  ];
}

function finalizeAgentReply(
  list: ChatBubbleMessage[],
  streamId: string,
  finalMsg: { id: string; body: string },
): ChatBubbleMessage[] {
  const streamIdx = list.findIndex((m) => m.id === streamId);
  if (streamIdx >= 0) {
    const next = [...list];
    next[streamIdx] = {
      id: finalMsg.id,
      role: "agent",
      body: finalMsg.body,
      pending: false,
      streaming: false,
    };
    return next;
  }

  const existingIdx = list.findIndex((m) => m.id === finalMsg.id);
  if (existingIdx >= 0) {
    const next = [...list];
    next[existingIdx] = {
      ...next[existingIdx],
      body: finalMsg.body,
      pending: false,
      streaming: false,
    };
    return next;
  }

  return [
    ...list,
    {
      id: finalMsg.id,
      role: "agent",
      body: finalMsg.body,
      pending: false,
      streaming: false,
    },
  ];
}

export default function ChatPage() {
  const [contactId, setContactId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatBubbleMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [agentError, setAgentError] = useState<AgentErrorBanner | null>(null);
  const [activeModelLabel, setActiveModelLabel] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const echoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sessionForm = useForm<SessionValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: { name: "", email: "" },
  });

  function clearEchoWatchdog() {
    if (echoTimerRef.current) {
      clearTimeout(echoTimerRef.current);
      echoTimerRef.current = null;
    }
  }

  useEffect(() => {
    const stored = localStorage.getItem(CONTACT_STORAGE_KEY);
    if (stored) setContactId(stored);

    fetch("/api/agent/config")
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { config?: AgentHarnessConfig };
        if (data.config) {
          setActiveModelLabel(data.config.model);
        }
      })
      .catch(() => {
        // Non-critical header badge
      });
  }, []);

  useEffect(() => {
    if (!contactId) return;

    let cancelled = false;
    setHistoryLoading(true);
    setSendError(null);
    setAgentError(null);

    fetch(`/api/chat/messages?contactId=${encodeURIComponent(contactId)}`)
      .then(async (res) => {
        const data = (await res.json()) as { messages?: ChatBubbleMessage[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Failed to load history");
        if (!cancelled && data.messages) {
          setMessages(data.messages.map((m) => ({ ...m, pending: false, streaming: false })));
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setSendError(e instanceof Error ? e.message : "Failed to load history");
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    const source = new EventSource(`/api/chat/stream?contactId=${encodeURIComponent(contactId)}`);
    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as ChatHubEvent;

        if (payload.type === "user.message") {
          clearEchoWatchdog();
          setMessages((prev) => upsertUserEcho(prev, { id: payload.messageId, body: payload.body }));
          setAgentError(null);
          setTyping(true);
          return;
        }

        if (payload.type === "agent.start") {
          clearEchoWatchdog();
          setAgentError(null);
          setActiveModelLabel(payload.model);
          setTyping(true);
          return;
        }

        if (payload.type === "agent.delta") {
          clearEchoWatchdog();
          setTyping(false);
          setMessages((prev) => appendAgentDelta(prev, payload.streamId, payload.delta));
          return;
        }

        if (payload.type === "agent.done") {
          clearEchoWatchdog();
          setTyping(false);
          setMessages((prev) =>
            finalizeAgentReply(prev, payload.streamId, {
              id: payload.messageId,
              body: payload.body,
            }),
          );
          return;
        }

        if (payload.type === "agent.superseded") {
          clearEchoWatchdog();
          setTyping(false);
          setMessages((prev) => prev.filter((m) => m.id !== payload.streamId));
          return;
        }

        if (payload.type === "agent.error") {
          clearEchoWatchdog();
          setTyping(false);
          setMessages((prev) => prev.filter((m) => m.id !== payload.streamId));
          setAgentError({
            code: payload.code,
            message: payload.message,
          });
        }
      } catch {
        // ignore malformed events
      }
    };

    return () => {
      cancelled = true;
      clearEchoWatchdog();
      source.close();
    };
  }, [contactId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing, agentError]);

  async function onSessionSubmit(values: SessionValues) {
    setSessionError(null);
    const res = await fetch("/api/chat/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = (await res.json()) as { contactId?: string; error?: string };
    if (!res.ok || !data.contactId) {
      setSessionError(typeof data.error === "string" ? data.error : "Could not start session");
      return;
    }
    localStorage.setItem(CONTACT_STORAGE_KEY, data.contactId);
    setContactId(data.contactId);
    setMessages([]);
  }

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    if (!contactId) return;
    const text = draft.trim();
    if (!text) return;

    setSendError(null);
    setAgentError(null);
    setTyping(true);
    const optimisticId = `pending-${Date.now()}`;
    setMessages((prev) => [...prev, { id: optimisticId, role: "user", body: text, pending: true }]);
    setDraft("");

    clearEchoWatchdog();
    echoTimerRef.current = setTimeout(() => {
      setTyping(false);
      setAgentError({
        code: "echo_timeout",
        message:
          "Timed out waiting for HighLevel's InboundMessage webhook echo. Verify your public tunnel and Marketplace webhook URL.",
      });
    }, ECHO_TIMEOUT_MS);

    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId, text }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        clearEchoWatchdog();
        setTyping(false);
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setSendError(typeof data.error === "string" ? data.error : "Send failed");
      }
    } catch {
      clearEchoWatchdog();
      setTyping(false);
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setSendError("Network error while sending message");
    }
  }

  function startOver() {
    clearEchoWatchdog();
    localStorage.removeItem(CONTACT_STORAGE_KEY);
    setContactId(null);
    setMessages([]);
    setTyping(false);
    setSendError(null);
    setAgentError(null);
    sessionForm.reset();
  }

  if (!contactId) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Start a chat</CardTitle>
            <CardDescription>Enter your details to open a Live Chat conversation via our custom UI.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...sessionForm}>
              <form onSubmit={sessionForm.handleSubmit(onSessionSubmit)} className="space-y-4">
                <FormField
                  control={sessionForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Your name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={sessionForm.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="you@example.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {sessionError ? <p className="text-sm text-destructive">{sessionError}</p> : null}
                <Button type="submit" className="w-full" disabled={sessionForm.formState.isSubmitting}>
                  Continue
                </Button>
              </form>
            </Form>
            <div className="mt-4 flex items-center justify-center gap-4 text-sm text-muted-foreground">
              <Link href="/" className="underline underline-offset-4">
                Back home
              </Link>
              <span>·</span>
              <Link href="/config" className="underline underline-offset-4">
                Agent Config
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-screen max-w-lg flex-col">
      <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold">Chat</h1>
            {activeModelLabel ? (
              <Badge variant="secondary" className="truncate text-[11px]">
                {activeModelLabel}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">Contact {contactId.slice(0, 8)}…</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/config">
              <Settings2 className="size-4" />
              Config
            </Link>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={startOver}>
            New details
          </Button>
        </div>
      </header>

      <ScrollArea className="min-h-0 flex-1 px-4">
        <div className="flex flex-col gap-3 py-4">
          {historyLoading ? <ChatSkeleton /> : null}
          {!historyLoading
            ? messages.map((message) => <MessageBubble key={message.id} message={message} />)
            : null}
          {typing ? <TypingIndicator /> : null}
          {agentError ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>Agent reply failed</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{agentError.message}</p>
                {CONFIG_FIXABLE_CODES.has(agentError.code) ? (
                  <Link href="/config" className="inline-block font-medium underline underline-offset-4">
                    Open Agent Config →
                  </Link>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      <footer className="border-t p-4">
        {sendError ? <p className="mb-2 text-sm text-destructive">{sendError}</p> : null}
        <form onSubmit={onSend} className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message…"
            autoComplete="off"
          />
          <Button type="submit" disabled={!draft.trim()}>
            Send
          </Button>
        </form>
      </footer>
    </main>
  );
}
