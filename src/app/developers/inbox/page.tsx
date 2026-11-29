"use client";

import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";

import { DevelopersShell } from "@/components/developers/developers-shell";
import { ConversationList } from "@/components/inbox/conversation-list";
import { MessageThread, type ThreadMessage } from "@/components/inbox/message-thread";
import { InboxSkeleton } from "@/components/inbox/inbox-skeleton";
import { InboxThreadSkeleton } from "@/components/inbox/inbox-thread-skeleton";
import { Button } from "@/components/ui/button";
import type { ConversationListItem } from "@/lib/db/conversations";
import { observabilityUrl } from "@/lib/observability/links";

type ConversationDetailResponse = {
  conversation: {
    id: string;
    contactId: string;
    contactName: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    handedOverAt: string | null;
    handoverReason: string | null;
    handoverSummary: string | null;
    handoverOwnerId: string | null;
    handoverOwnerName: string | null;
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

  const langfuseHref = observabilityUrl();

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

  async function refreshAll() {
    await loadList();
    if (selectedId) await loadThread(selectedId);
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

  return (
    <DevelopersShell active="inbox">
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
          <p className="text-sm text-muted-foreground">Conversations and agent runs stored locally.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" type="button" className="gap-2" onClick={() => refreshAll()}>
            <RefreshCw className="size-4" aria-hidden />
            Refresh
          </Button>
          {langfuseHref ? (
            <Button variant="outline" className="gap-2" asChild>
              <a href={langfuseHref} target="_blank" rel="noopener noreferrer">
                Observability
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </Button>
          ) : null}
        </div>
      </header>

      {listLoading && !items.length ? (
        <InboxSkeleton />
      ) : (
        <div className="flex h-[calc(100vh-8rem)] overflow-hidden rounded-lg border">
          <div className="h-full w-[30%] shrink-0 overflow-y-auto border-r">
            <ConversationList items={items} selectedId={selectedId} onSelect={setSelectedId} />
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {!selectedId ? (
              <p className="p-6 text-sm text-muted-foreground">Select a conversation.</p>
            ) : threadLoading && !thread ? (
              <InboxThreadSkeleton />
            ) : thread ? (
              <MessageThread
                contactLabel={contactLabel}
                contactEmail={thread.conversation.contactEmail}
                contactPhone={thread.conversation.contactPhone}
                conversationId={thread.conversation.id}
                handedOverAt={thread.conversation.handedOverAt}
                handoverReason={thread.conversation.handoverReason}
                handoverSummary={thread.conversation.handoverSummary}
                handoverOwnerId={thread.conversation.handoverOwnerId}
                handoverOwnerName={thread.conversation.handoverOwnerName}
                messages={thread.messages}
              />
            ) : (
              <p className="p-6 text-sm text-destructive">Could not load conversation.</p>
            )}
          </div>
        </div>
      )}
    </DevelopersShell>
  );
}