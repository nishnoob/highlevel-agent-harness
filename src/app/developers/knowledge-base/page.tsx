"use client";

import { useEffect, useState } from "react";
import { AlertCircle, BookOpen } from "lucide-react";

import { KbChunkPanel, type KbChunkPanelChunk, type KbChunkPanelDocument } from "@/components/kb/kb-chunk-panel";
import { KbDocumentList, type KbDocumentListItem } from "@/components/kb/kb-document-list";
import { KbSkeleton } from "@/components/kb/kb-skeleton";
import { DevelopersShell } from "@/components/developers/developers-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

type KbStats = {
  documentCount: number;
  chunkCount: number;
  embeddingModel: string | null;
  lastIngestedAt: string | null;
};

type KbListResponse = {
  stats?: KbStats;
  documents?: KbDocumentListItem[];
  error?: string;
};

type KbDetailResponse = {
  document?: KbChunkPanelDocument;
  chunks?: KbChunkPanelChunk[];
  error?: string;
};

export default function KnowledgeBasePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<KbStats | null>(null);
  const [documents, setDocuments] = useState<KbDocumentListItem[]>([]);
  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<KbChunkPanelDocument | null>(null);
  const [chunks, setChunks] = useState<KbChunkPanelChunk[]>([]);
  const [chunksLoading, setChunksLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch("/api/kb")
      .then(async (res) => {
        const data = (await res.json()) as KbListResponse;
        if (!res.ok) throw new Error(data.error ?? "Failed to load knowledge base");
        if (cancelled) return;
        const docs = data.documents ?? [];
        setDocuments(docs);
        setStats(data.stats ?? null);
        setSelectedId((prev) => {
          if (prev && docs.some((d) => d.id === prev)) return prev;
          return docs[0]?.id ?? null;
        });
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load knowledge base");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setChunks([]);
      return;
    }

    let cancelled = false;
    setChunksLoading(true);
    fetch(`/api/kb/${encodeURIComponent(selectedId)}`)
      .then(async (res) => {
        const data = (await res.json()) as KbDetailResponse;
        if (!res.ok) throw new Error(data.error ?? "Failed to load document");
        if (cancelled) return;
        setDetail(data.document ?? null);
        setChunks(data.chunks ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
          setChunks([]);
        }
      })
      .finally(() => {
        if (!cancelled) setChunksLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  return (
    <DevelopersShell active="knowledge-base">
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-6">
        <header className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BookOpen className="size-6 shrink-0" aria-hidden />
            Knowledge base
          </h1>
          <p className="text-muted-foreground text-sm">
            Read-only view of ingested dealership docs and chunks. Run{" "}
            <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">npm run kb:ingest</code> after editing
            files under <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">knowledge-base/</code>.
          </p>
          {stats ? (
            <p className="text-muted-foreground text-xs">
              {stats.documentCount} documents · {stats.chunkCount} chunks
              {stats.embeddingModel ? ` · ${stats.embeddingModel}` : ""}
              {stats.lastIngestedAt ? ` · last ingest ${new Date(stats.lastIngestedAt).toLocaleString()}` : ""}
            </p>
          ) : null}
        </header>

        {error ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden />
            <AlertTitle>Could not load knowledge base</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {loading ? (
          <KbSkeleton />
        ) : documents.length === 0 ? (
          <div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
            No documents in the database. Run <code className="font-mono">npm run kb:ingest</code> to ingest the Markdown
            files.
          </div>
        ) : (
          <div className="grid min-h-[480px] flex-1 gap-4 lg:grid-cols-[280px_1fr]">
            <div className="border-border flex min-h-0 flex-col rounded-lg border p-3">
              <KbDocumentList
                documents={documents}
                selectedId={selectedId}
                filter={filter}
                onFilterChange={setFilter}
                onSelect={setSelectedId}
              />
            </div>
            <div className="border-border flex min-h-0 flex-col rounded-lg border p-4">
              <KbChunkPanel document={detail} chunks={chunks} loading={chunksLoading} />
            </div>
          </div>
        )}
      </div>
    </DevelopersShell>
  );
}