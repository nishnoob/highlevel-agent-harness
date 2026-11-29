import { Badge } from "@/components/ui/badge";
import type { AgentRunStatus } from "@/lib/db/schema";

const PENDING_STALE_MS = 5 * 60 * 1000;

export function displayRunStatus(
  status: AgentRunStatus,
  createdAt: string,
  finishedAt: string | null,
): { label: string; variant: "default" | "secondary" | "destructive" | "outline" } {
  if (status === "pending") {
    const created = new Date(createdAt).getTime();
    if (!finishedAt && Date.now() - created > PENDING_STALE_MS) {
      return { label: "interrupted", variant: "outline" };
    }
    return { label: "pending", variant: "secondary" };
  }
  if (status === "completed") return { label: "completed", variant: "default" };
  if (status === "aborted") return { label: "aborted", variant: "outline" };
  return { label: "failed", variant: "destructive" };
}

export function runStatusShouldShow(
  status: AgentRunStatus,
  createdAt: string,
  finishedAt: string | null,
): boolean {
  return displayRunStatus(status, createdAt, finishedAt).label !== "completed";
}

export function RunStatusBadge(props: { status: AgentRunStatus; createdAt: string; finishedAt?: string | null }) {
  const finished = props.finishedAt ?? null;
  if (!runStatusShouldShow(props.status, props.createdAt, finished)) {
    return null;
  }
  const { label, variant } = displayRunStatus(props.status, props.createdAt, finished);
  return <Badge variant={variant}>{label}</Badge>;
}