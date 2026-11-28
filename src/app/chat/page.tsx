"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";

import { ChatSkeleton } from "@/components/chat/chat-skeleton";
import { MessageBubble, type ChatBubbleMessage } from "@/components/chat/message-bubble";
import { TypingIndicator } from "@/components/chat/typing-indicator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ChatHubEvent } from "@/lib/chat-hub";
import { sessionSchema } from "@/lib/chat-schemas";

const CONTACT_STORAGE_KEY = "highlevel-chat-contact-id";

type SessionValues = z.infer<typeof sessionSchema>;

function upsertMessage(list: ChatBubbleMessage[], incoming: ChatBubbleMessage): ChatBubbleMessage[] {
  const withoutPending = incoming.role === "user"
    ? list.filter((m) => !(m.pending && m.role === "user" && m.body === incoming.body))
  : list;

  const existing = withoutPending.findIndex((m) => m.id === incoming.id);
  if (existing >= 0) {
    const next = [...withoutPending];
    next[existing] = { ...next[existing], ...incoming, pending: false };
    return next;
  }
  return [...withoutPending, { ...incoming, pending: false }];
}

export default function ChatPage() {
  const [contactId, setContactId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatBubbleMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const sessionForm = useForm<SessionValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: { name: "", email: "" },
  });

  useEffect(() => {
    const stored = localStorage.getItem(CONTACT_STORAGE_KEY);
    if (stored) setContactId(stored);
  }, []);

  useEffect(() => {
    if (!contactId) return;

    let cancelled = false;
    setHistoryLoading(true);
    setSendError(null);

    fetch(`/api/chat/messages?contactId=${encodeURIComponent(contactId)}`)
      .then(async (res) => {
        const data = (await res.json()) as { messages?: ChatBubbleMessage[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Failed to load history");
        if (!cancelled && data.messages) {
          setMessages(data.messages.map((m) => ({ ...m, pending: false })));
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
        const msg: ChatBubbleMessage = {
          id: payload.messageId,
          role: payload.role,
          body: payload.body,
          pending: false,
        };
        setMessages((prev) => upsertMessage(prev, msg));
        if (payload.role === "agent") setTyping(false);
      } catch {
        // ignore malformed events
      }
    };

    return () => {
      cancelled = true;
      source.close();
    };
  }, [contactId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing]);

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
    setTyping(true);
    const optimisticId = `pending-${Date.now()}`;
    setMessages((prev) => [...prev, { id: optimisticId, role: "user", body: text, pending: true }]);
    setDraft("");

    const res = await fetch("/api/chat/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId, text }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setTyping(false);
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setSendError(typeof data.error === "string" ? data.error : "Send failed");
    }
  }

  function startOver() {
    localStorage.removeItem(CONTACT_STORAGE_KEY);
    setContactId(null);
    setMessages([]);
    setTyping(false);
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
            <p className="mt-4 text-center text-sm text-muted-foreground">
              <Link href="/" className="underline underline-offset-4">
                Back home
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <div>
          <h1 className="text-lg font-semibold">Chat</h1>
          <p className="text-xs text-muted-foreground">Echo loop · contact {contactId.slice(0, 8)}…</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={startOver}>
          New details
        </Button>
      </header>

      <ScrollArea className="min-h-0 flex-1 px-4">
        <div className="flex flex-col gap-3 py-4">
          {historyLoading ? <ChatSkeleton /> : null}
          {!historyLoading
            ? messages.map((message) => <MessageBubble key={message.id} message={message} />)
            : null}
          {typing ? <TypingIndicator /> : null}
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