import { RunStatusBadge } from "@/components/inbox/run-status-badge";
import type { AgentRunStatus } from "@/lib/db/schema";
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
    createdAt: string;
    finishedAt: string | null;
  };
};

export function MessageThread(props: {
  contactLabel: string;
  messages: ThreadMessage[];
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{props.contactLabel}</h2>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
        {props.messages.map((m) => (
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
                </>
              ) : null}
            </div>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}