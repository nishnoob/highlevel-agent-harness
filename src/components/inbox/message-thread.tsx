import { useEffect, useRef } from "react";
import { Bot, ExternalLink } from "lucide-react";

import { MessageToolCalls } from "@/components/inbox/tool-calls";
import { RunStatusBadge, runStatusShouldShow } from "@/components/inbox/run-status-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AgentRunStatus, HandoverReason } from "@/lib/db/schema";
import {
  dayKey,
  formatMessageDayLabel,
  formatMessageTime,
  initialsFromLabel,
} from "@/lib/format-date";
import { sessionUrl, traceUrl } from "@/lib/observability/links";
import type { MessageToolCallSummary } from "@/lib/inbox/tool-calls-from-parts";
import { cn } from "@/lib/utils";

export type ThreadMessage = {
  id: string;
  sender: "customer" | "agent";
  channel: string;
  body: string;
  dateAdded: string;
  toolCalls?: MessageToolCallSummary[];
  run?: {
    id: string;
    status: AgentRunStatus;
    errorCode: string | null;
    provider: string | null;
    model: string | null;
    langfuseTraceId: string | null;
    createdAt: string;
    finishedAt: string | null;
  };
};

type MessageRow = { kind: "divider"; label: string; key: string } | { kind: "message"; message: ThreadMessage };

const HANDOVER_REASON_LABELS: Record<HandoverReason, string> = {
  explicit_request: "Explicit request",
  frustration: "Frustration",
  out_of_scope: "Out of scope",
};

function handoverReasonLabel(reason: string | null | undefined): string | null {
  if (!reason) return null;
  if (reason in HANDOVER_REASON_LABELS) {
    return HANDOVER_REASON_LABELS[reason as HandoverReason];
  }
  return reason;
}

function buildMessageRows(sorted: ThreadMessage[]): MessageRow[] {
  const rows: MessageRow[] = [];
  let lastDay: string | null = null;
  for (const message of sorted) {
    const dk = dayKey(message.dateAdded);
    if (dk !== lastDay) {
      rows.push({ kind: "divider", label: formatMessageDayLabel(message.dateAdded), key: `d-${dk}` });
      lastDay = dk;
    }
    rows.push({ kind: "message", message });
  }
  return rows;
}

export function MessageThread(props: {
  contactLabel: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  conversationId?: string;
  handedOverAt?: string | null;
  handoverReason?: string | null;
  handoverSummary?: string | null;
  handoverOwnerId?: string | null;
  handoverOwnerName?: string | null;
  messages: ThreadMessage[];
}) {
  const sessionHref = props.conversationId ? sessionUrl(props.conversationId) : null;
  const scrollRef = useRef<HTMLDivElement>(null);
  const sorted = [...props.messages].sort(
    (a, b) => new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime(),
  );
  const rows = buildMessageRows(sorted);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [props.conversationId]);

  const contactBits = [props.contactEmail, props.contactPhone].filter(Boolean);
  const isHandedOver = Boolean(props.handedOverAt);
  const reasonLabel = handoverReasonLabel(props.handoverReason);
  const ownerLabel = props.handoverOwnerName?.trim() || props.handoverOwnerId?.trim() || null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-3 border-b bg-muted px-4 py-3">
        <Avatar className="size-9">
          <AvatarFallback className="text-xs">{initialsFromLabel(props.contactLabel)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{props.contactLabel}</p>
          {contactBits.length > 0 ? (
            <p className="truncate text-xs text-muted-foreground">{contactBits.join(" · ")}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isHandedOver ? (
            <Badge
              variant="outline"
              className="border-orange-500 bg-orange-500/15 text-orange-700 dark:text-orange-400"
            >
              Handed over
            </Badge>
          ) : null}
          {sessionHref ? (
            <Button variant="outline" size="sm" asChild>
              <a href={sessionHref} target="_blank" rel="noopener noreferrer">
                Langfuse session
                <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-background p-4">
        {rows.map((row) => {
          if (row.kind === "divider") {
            return (
              <div key={row.key} className="flex items-center gap-3 py-1">
                <div className="h-px flex-1 bg-border" />
                <span className="shrink-0 text-xs font-medium text-muted-foreground">{row.label}</span>
                <div className="h-px flex-1 bg-border" />
              </div>
            );
          }

          const m = row.message;
          const isAgent = m.sender === "agent";
          const traceHref = m.run?.langfuseTraceId != null ? traceUrl(m.run.langfuseTraceId) : null;
          const showRunBadge =
            m.run &&
            runStatusShouldShow(m.run.status, m.run.createdAt, m.run.finishedAt ?? null);

          return (
            <div key={m.id} className={cn("flex gap-2", isAgent ? "flex-row-reverse" : "flex-row")}>
              <Avatar className="size-8 shrink-0">
                {isAgent ? (
                  <AvatarFallback className="bg-primary/15 text-primary">
                    <Bot className="size-4" aria-hidden />
                  </AvatarFallback>
                ) : (
                  <AvatarFallback className="text-xs">{initialsFromLabel(props.contactLabel)}</AvatarFallback>
                )}
              </Avatar>
              <div className={cn("flex max-w-[70%] flex-col gap-1", isAgent ? "items-end" : "items-start")}>
                {isAgent && m.toolCalls && m.toolCalls.length > 0 ? (
                  <MessageToolCalls toolCalls={m.toolCalls} />
                ) : null}
                <div
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm whitespace-pre-wrap",
                    isAgent ? "bg-primary/10 text-foreground" : "bg-muted text-foreground",
                  )}
                >
                  {m.body}
                </div>
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground",
                    isAgent ? "justify-end" : "justify-start",
                  )}
                >
                  <span>{formatMessageTime(m.dateAdded)}</span>
                  {showRunBadge ? (
                    <>
                      <span>·</span>
                      <RunStatusBadge status={m.run!.status} createdAt={m.run!.createdAt} finishedAt={m.run!.finishedAt} />
                    </>
                  ) : null}
                  {m.run?.errorCode ? (
                    <>
                      <span>·</span>
                      <span className="text-destructive">{m.run.errorCode}</span>
                    </>
                  ) : null}
                  {traceHref ? (
                    <>
                      <span>·</span>
                      <a
                        href={traceHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium text-foreground hover:underline"
                      >
                        View trace
                        <ExternalLink className="size-3 shrink-0" aria-hidden />
                      </a>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {isHandedOver ? (
        <div className="shrink-0 border-t bg-muted/50 px-4 py-3 text-sm">
          <p className="font-medium">Human handover</p>
          {reasonLabel ? (
            <p className="mt-1 text-muted-foreground">
              Reason: <span className="text-foreground">{reasonLabel}</span>
            </p>
          ) : null}
          {props.handoverSummary?.trim() ? (
            <p className="mt-1 text-muted-foreground">
              Summary: <span className="text-foreground">{props.handoverSummary.trim()}</span>
            </p>
          ) : null}
          {ownerLabel ? (
            <p className="mt-1 text-muted-foreground">
              Owner: <span className="text-foreground">{ownerLabel}</span>
            </p>
          ) : null}
          <p className="mt-2 text-xs text-muted-foreground">
            The agent no longer listens to new messages in this conversation. Staff can reply from HighLevel.
          </p>
        </div>
      ) : null}
    </div>
  );
}