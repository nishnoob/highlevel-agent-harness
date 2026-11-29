import { Badge } from "@/components/ui/badge";
import type { TurnTraceStatus } from "@/lib/db/schema";

const VARIANT: Record<TurnTraceStatus, "default" | "secondary" | "destructive" | "outline"> = {
  completed: "default",
  pending: "secondary",
  failed: "destructive",
  aborted: "outline",
};

export function TraceStatusBadge({ status }: { status: TurnTraceStatus }) {
  return <Badge variant={VARIANT[status]}>{status}</Badge>;
}