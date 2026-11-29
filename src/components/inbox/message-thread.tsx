import { ExternalLink } from "lucide-react";

import { RunStatusBadge } from "@/components/inbox/run-status-badge";
import { Button } from "@/components/ui/button";
import type { AgentRunStatus } from "@/lib/db/schema";
import { sessionUrl, traceUrl } from "@/lib/observability/links";
import { cn } from "@/lib/utils";

export type ThreadMessage = {
  id: string;
  sender: "customer" | "agent";
  channel: string;
  body: string;
  dateAdded: string;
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

export function MessageThread(props: {
  contactLabel: string;
  conversationId?: string;
  messages: ThreadMessage[];
}) {
  const sessionHref = props.conversationId ? sessionUrl(props.conversationId) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{props.contactLabel}</h2>
        {sessionHref ? (
          <Button variant="outline" size="sm" asChild>
            <a href={sessionHref} target="_blank" rel="noopener noreferrer">
              Langfuse session
              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
            </a>
          </Button>
        ) : null}
      </div>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
        {props.messages.map((m) => {
          const traceHref =
            m.run?.langfuseTraceId != null ? traceUrl(m.run.langfuseTraceId) : null;
          return (
          <div
            key={m.id}
            className={cn(
              "rounded-lg border px-3 py-2 text-sm",
              m.sender === "customer" ? "border-border bg-muted/20" : "border-primary/30 bg-primary/5",
            )}
          >
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{m.sender === "customer" ? "Customer" : "Agent"}</span>
              <span>·</span>
              <span>{m.channel}</span>
              <span>·</span>
              <span>{new Date(m.dateAdded).toLocaleString()}</span>
              {m.run ? (
                <>
                  <RunStatusBadge status={m.run.status} createdAt={m.run.createdAt} finishedAt={m.run.finishedAt} />
                  {m.run.errorCode ? <span className="text-destructive">{m.run.errorCode}</span> : null}
                  {traceHref ? (
                    <a
                      href={traceHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      View trace
                      <ExternalLink className="size-3 shrink-0" aria-hidden />
                    </a>
                  ) : null}
                </>
              ) : null}
            </div>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </div>
          );
        })}
      </div>
    </div>
  );
}