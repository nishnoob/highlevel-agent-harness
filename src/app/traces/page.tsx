"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { TraceDetailView } from "@/components/traces/trace-detail";
import { TracesList, TracesPagination } from "@/components/traces/traces-list";
import { TracesSkeleton } from "@/components/traces/traces-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TraceDetail, TraceListItem } from "@/lib/db/traces";
import { TURN_TRACE_STATUSES } from "@/lib/db/schema";
import { LLM_PROVIDER_IDS } from "@/lib/llm/catalog";

type TracesApiResponse = {
  items: TraceListItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export default function TracesPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<TraceListItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TraceDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [ragFilter, setRagFilter] = useState<string>("all");
  const [conversationFilter, setConversationFilter] = useState("");

  const loadList = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (providerFilter !== "all") params.set("provider", providerFilter);
    if (ragFilter === "true") params.set("ragTriggered", "true");
    if (ragFilter === "false") params.set("ragTriggered", "false");
    if (conversationFilter.trim()) params.set("conversationId", conversationFilter.trim());

    try {
      const res = await fetch(`/api/traces?${params.toString()}`);
      const data = (await res.json()) as TracesApiResponse;
      if (!res.ok) throw new Error("Failed to load traces");
      setItems(data.items);
      setTotalPages(data.totalPages);
      if (data.items.length > 0) {
        setSelectedId((prev) => prev ?? data.items[0]!.id);
      }
    } catch {
      setItems([]);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, providerFilter, ragFilter, conversationFilter]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    fetch(`/api/traces/${selectedId}`)
      .then(async (res) => {
        const data = (await res.json()) as { trace?: TraceDetail };
        if (!res.ok || !data.trace) throw new Error("Failed to load trace");
        if (!cancelled) setDetail(data.trace);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6 md:p-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Turn traces</h1>
          <p className="text-sm text-muted-foreground">Inspect harness turns, latency, and conversation windows.</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setPage(1);
              setSelectedId(null);
              loadList();
            }}
          >
            Refresh
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">Storefront</Link>
          </Button>
        </div>
      </header>

      <TracesInspectorBody
        loading={loading}
        items={items}
        page={page}
        totalPages={totalPages}
        onPage={setPage}
        selectedId={selectedId}
        onSelect={setSelectedId}
        detail={detail}
        detailLoading={detailLoading}
        statusFilter={statusFilter}
        onStatusFilter={setStatusFilter}
        providerFilter={providerFilter}
        onProviderFilter={setProviderFilter}
        ragFilter={ragFilter}
        onRagFilter={setRagFilter}
        conversationFilter={conversationFilter}
        onConversationFilter={setConversationFilter}
        onApplyFilters={() => {
          setPage(1);
          setSelectedId(null);
          loadList();
        }}
      />
    </main>
  );
}

function TracesInspectorBody(props: {
  loading: boolean;
  items: TraceListItem[];
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  detail: TraceDetail | null;
  detailLoading: boolean;
  statusFilter: string;
  onStatusFilter: (v: string) => void;
  providerFilter: string;
  onProviderFilter: (v: string) => void;
  ragFilter: string;
  onRagFilter: (v: string) => void;
  conversationFilter: string;
  onConversationFilter: (v: string) => void;
  onApplyFilters: () => void;
}) {
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Select value={props.statusFilter} onValueChange={props.onStatusFilter}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {TURN_TRACE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={props.providerFilter} onValueChange={props.onProviderFilter}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Provider" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All providers</SelectItem>
            {LLM_PROVIDER_IDS.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={props.ragFilter} onValueChange={props.onRagFilter}>
          <SelectTrigger className="w-32">
            <SelectValue placeholder="RAG" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">RAG: any</SelectItem>
            <SelectItem value="true">RAG on</SelectItem>
            <SelectItem value="false">RAG off</SelectItem>
          </SelectContent>
        </Select>
        <Input
          className="max-w-xs"
          placeholder="Conversation id"
          value={props.conversationFilter}
          onChange={(e) => props.onConversationFilter(e.target.value)}
        />
        <Button type="button" variant="secondary" onClick={props.onApplyFilters}>
          Apply
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {props.loading ? <TracesSkeleton /> : <TracesList items={props.items} selectedId={props.selectedId} onSelect={props.onSelect} />}
          <TracesPagination page={props.page} totalPages={props.totalPages} onPage={props.onPage} />
        </div>
        <TraceDetailPanel detail={props.detail} detailLoading={props.detailLoading} selectedId={props.selectedId} />
      </div>
    </>
  );
}

function TraceDetailPanel({
  detail,
  detailLoading,
  selectedId,
}: {
  detail: TraceDetail | null;
  detailLoading: boolean;
  selectedId: string | null;
}) {
  if (!selectedId) {
    return <p className="text-sm text-muted-foreground">Select a trace to inspect.</p>;
  }
  if (detailLoading) {
    return <TracesSkeleton />;
  }
  if (!detail) {
    return <p className="text-sm text-destructive">Could not load trace detail.</p>;
  }
  return <TraceDetailView trace={detail} />;
}