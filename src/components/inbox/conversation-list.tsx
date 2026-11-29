import { displayRunStatus, RunStatusBadge, runStatusShouldShow } from "@/components/inbox/run-status-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { ConversationListItem } from "@/lib/db/conversations";
import { formatConversationTimestamp, initialsFromLabel } from "@/lib/format-date";
import { cn } from "@/lib/utils";

export function ConversationList(props: {
  items: ConversationListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (props.items.length === 0) {
    return <p className="px-3 py-6 text-sm text-muted-foreground">No conversations yet.</p>;
  }

  return (
    <ul className="divide-y">
      {props.items.map((item) => {
        const name = item.contactName?.trim() || item.contactId;
        const runLabel =
          item.latestRunStatus && item.latestRunCreatedAt && runStatusShouldShow(item.latestRunStatus, item.latestRunCreatedAt, null)
            ? displayRunStatus(item.latestRunStatus, item.latestRunCreatedAt, null).label
            : null;

        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => props.onSelect(item.id)}
              className={cn(
                "flex w-full gap-3 px-3 py-3 text-left transition-colors",
                props.selectedId === item.id ? "bg-muted/80" : "hover:bg-muted/40",
              )}
            >
              <Avatar className="size-9 shrink-0">
                <AvatarFallback className="text-xs">{initialsFromLabel(name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{name}</span>
                  {item.latestRunStatus && item.latestRunCreatedAt ? (
                    <RunStatusBadge status={item.latestRunStatus} createdAt={item.latestRunCreatedAt} />
                  ) : null}
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {item.lastMessagePreview ?? "—"}
                  {runLabel ? ` · ${runLabel}` : ""}
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {formatConversationTimestamp(item.lastMessageAt)}
                </p>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}