import { cn } from "@/lib/utils";

export type KbDocumentListItem = {
  id: string;
  category: string;
  title: string;
  chunkCount: number;
};

export function KbDocumentList(props: {
  documents: KbDocumentListItem[];
  selectedId: string | null;
  filter: string;
  onFilterChange: (value: string) => void;
  onSelect: (id: string) => void;
}) {
  const q = props.filter.trim().toLowerCase();
  const filtered = props.documents.filter((doc) => {
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.id.toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q)
    );
  });

  const byCategory = new Map<string, KbDocumentListItem[]>();
  for (const doc of filtered) {
    const list = byCategory.get(doc.category) ?? [];
    list.push(doc);
    byCategory.set(doc.category, list);
  }

  const categories = [...byCategory.keys()].sort();

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <input
        type="search"
        value={props.filter}
        onChange={(e) => props.onFilterChange(e.target.value)}
        placeholder="Filter documents…"
        className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      />
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {categories.length === 0 ? (
          <p className="text-muted-foreground px-1 text-sm">No documents match.</p>
        ) : (
          <ul className="space-y-4">
            {categories.map((category) => (
              <li key={category}>
                <p className="text-muted-foreground mb-1 px-2 text-xs font-semibold tracking-wide uppercase">
                  {category}
                </p>
                <ul className="space-y-0.5">
                  {(byCategory.get(category) ?? []).map((doc) => (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => props.onSelect(doc.id)}
                        className={cn(
                          "hover:bg-muted/60 w-full rounded-md px-2 py-2 text-left text-sm transition-colors",
                          props.selectedId === doc.id && "bg-muted",
                        )}
                      >
                        <p className="font-medium leading-snug">{doc.title}</p>
                        <p className="text-muted-foreground text-xs">
                          {doc.chunkCount} {doc.chunkCount === 1 ? "chunk" : "chunks"}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}