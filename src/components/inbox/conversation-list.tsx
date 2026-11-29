import { displayRunStatus, RunStatusBadge } from "@/components/inbox/run-status-badge";
import type { ConversationListItem } from "@/lib/db/conversations";
import { cn } from "@/lib/utils";

export function ConversationList(props: {
  items: ConversationListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (props.items.length === 0) {
    return <p className="text-sm text-muted-foreground">No conversations yet.</p>;
  }

  return (
    <ul className="space-y-2">
      {props.items.map((item) => {
        const name = item.contactName?.trim() || item.contactId;
        const runLabel =
          item.latestRunStatus && item.latestRunCreatedAt
            ? displayRunStatus(item.latestRunStatus, item.latestRunCreatedAt, null).label
            : null;

        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => props.onSelect(item.id)}
              className={cn(
                "w-full rounded-lg border p-3 text-left transition-colors",
                props.selectedId === item.id ? "border-primary bg-muted/50" : "border-border hover:bg-muted/30",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium truncate">{name}</span>
                {item.latestRunStatus && item.latestRunCreatedAt ? (
                  <RunStatusBadge
                    status={item.latestRunStatus}
                    createdAt={item.latestRunCreatedAt}
                  />
                ) : null}
              </div>
              <p className="mt-1 text-xs text-muted-foreground truncate">
                {item.lastMessagePreview ?? "—"}
                {runLabel ? ` · ${runLabel}` : ""}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">{new Date(item.lastMessageAt).toLocaleString()}</p>
            </button>
          </li>
        );
      })}
    </ul>
  );
}