"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { ConversationList } from "@/components/inbox/conversation-list";
import { MessageThread, type ThreadMessage } from "@/components/inbox/message-thread";
import { InboxSkeleton } from "@/components/inbox/inbox-skeleton";
import { Button } from "@/components/ui/button";
import type { ConversationListItem } from "@/lib/db/conversations";
import { observabilityUrl } from "@/lib/observability/links";

type ConversationDetailResponse = {
  conversation: {
    id: string;
    contactId: string;
    contactName: string | null;
    contactEmail: string | null;
  };
  messages: ThreadMessage[];
};

const POLL_MS = 3000;

export default function InboxPage() {
  const [listLoading, setListLoading] = useState(true);
  const [items, setItems] = useState<ConversationListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [thread, setThread] = useState<ConversationDetailResponse | null>(null);

  async function loadList() {
    try {
      const res = await fetch("/api/conversations");
      const data = (await res.json()) as { items: ConversationListItem[] };
      if (!res.ok) throw new Error("list failed");
      setItems(data.items);
      if (data.items.length > 0) {
        setSelectedId((prev) => prev ?? data.items[0]!.id);
      }
    } catch {
      setItems([]);
    } finally {
      setListLoading(false);
    }
  }

  async function loadThread(id: string) {
    setThreadLoading(true);
    try {
      const res = await fetch(`/api/conversations/${id}`);
      const data = (await res.json()) as ConversationDetailResponse;
      if (!res.ok) throw new Error("detail failed");
      setThread(data);
    } catch {
      setThread(null);
    } finally {
      setThreadLoading(false);
    }
  }

  useEffect(() => {
    loadList();
    const timer = setInterval(loadList, POLL_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setThread(null);
      return;
    }
    loadThread(selectedId);
    const timer = setInterval(() => loadThread(selectedId), POLL_MS);
    return () => clearInterval(timer);
  }, [selectedId]);

  const contactLabel =
    thread?.conversation.contactName?.trim() ||
    thread?.conversation.contactEmail ||
    thread?.conversation.contactId ||
    "Conversation";
  const langfuseHref = observabilityUrl();

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6 md:p-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
          <p className="text-sm text-muted-foreground">Conversations and agent runs stored locally.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" type="button" onClick={() => loadList()}>
            Refresh
          </Button>
          {langfuseHref ? (
            <Button variant="outline" asChild>
              <a href={langfuseHref} target="_blank" rel="noopener noreferrer">
                Observability
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link href="/">Storefront</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/config">Agent config</Link>
          </Button>
        </div>
      </header>

      {listLoading && !items.length ? (
        <InboxSkeleton />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <ConversationList items={items} selectedId={selectedId} onSelect={setSelectedId} />
          <div>
            {!selectedId ? (
              <p className="text-sm text-muted-foreground">Select a conversation.</p>
            ) : threadLoading && !thread ? (
              <InboxSkeleton />
            ) : thread ? (
              <MessageThread
                contactLabel={contactLabel}
                conversationId={thread.conversation.id}
                messages={thread.messages}
              />
            ) : (
              <p className="text-sm text-destructive">Could not load conversation.</p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}