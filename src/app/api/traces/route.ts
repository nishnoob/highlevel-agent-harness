import { listTraces } from "@/lib/db/traces";
import type { TurnTraceStatus } from "@/lib/db/schema";
import { TURN_TRACE_STATUSES } from "@/lib/db/schema";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize") ?? "20") || 20));

  const statusParam = url.searchParams.get("status");
  const status =
    statusParam && (TURN_TRACE_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as TurnTraceStatus)
      : undefined;

  const provider = url.searchParams.get("provider") ?? undefined;
  const conversationId = url.searchParams.get("conversationId") ?? undefined;
  const skillName = url.searchParams.get("skillName") ?? undefined;

  const ragParam = url.searchParams.get("ragTriggered");
  let ragTriggered: boolean | undefined;
  if (ragParam === "true") ragTriggered = true;
  if (ragParam === "false") ragTriggered = false;

  const { items, total } = await listTraces({
    page,
    pageSize,
    status,
    provider,
    conversationId,
    ragTriggered,
    skillName,
  });

  return Response.json({
    items,
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  });
}