import { TraceStatusBadge } from "@/components/traces/trace-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TraceListItem } from "@/lib/db/traces";

export function TracesList({
  items,
  selectedId,
  onSelect,
}: {
  items: TraceListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">No traces match these filters.</p>;
  }

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const active = item.id === selectedId;
        return (
          <li key={item.id}>
            <Card
              className={active ? "border-primary" : "cursor-pointer transition-colors hover:bg-muted/40"}
              onClick={() => onSelect(item.id)}
            >
              <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 p-4 pb-2">
                <CardTitle className="text-sm font-medium leading-snug">{item.triggerPreview}</CardTitle>
                <TraceStatusBadge status={item.status} />
              </CardHeader>
              <CardContent className="space-y-2 p-4 pt-0 text-xs text-muted-foreground">
                <p className="font-mono">{new Date(item.createdAt).toLocaleString()}</p>
                <div className="flex flex-wrap gap-2">
                  {item.windowSource ? <Badge variant="secondary">{item.windowSource}</Badge> : null}
                  {item.provider ? (
                    <Badge variant="outline">
                      {item.provider}/{item.model}
                    </Badge>
                  ) : null}
                  {item.ragTriggered ? <Badge>RAG</Badge> : null}
                </div>
                <p className="truncate">conv {item.conversationId}</p>
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

export function TracesPagination({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <button
        type="button"
        className="text-primary disabled:opacity-40"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <span className="text-muted-foreground">
        Page {page} of {Math.max(totalPages, 1)}
      </span>
      <button
        type="button"
        className="text-primary disabled:opacity-40"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}