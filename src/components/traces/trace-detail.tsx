import { TraceLatencyWaterfall } from "@/components/traces/trace-latency-waterfall";
import { TraceStatusBadge } from "@/components/traces/trace-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { TraceDetail } from "@/lib/db/traces";

export function TraceDetailView({ trace }: { trace: TraceDetail }) {
  const ragOn = trace.rag?.triggered ?? false;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <TraceStatusBadge status={trace.status} />
        {trace.provider && trace.model ? (
          <Badge variant="outline">
            {trace.provider} / {trace.model}
          </Badge>
        ) : null}
        {trace.windowSource ? <Badge variant="secondary">window: {trace.windowSource}</Badge> : null}
        <Badge variant={ragOn ? "default" : "outline"}>RAG {ragOn ? "on" : "off"}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Latency</CardTitle>
          <CardDescription>Per-phase breakdown for this turn</CardDescription>
        </CardHeader>
        <CardContent>
          <TraceLatencyWaterfall timings={trace.timings} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Token usage</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {trace.usage ? (
            <p>
              in {trace.usage.inputTokens} / out {trace.usage.outputTokens} / total {trace.usage.totalTokens}
            </p>
          ) : (
            <p className="text-muted-foreground">No usage recorded.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Trigger & reply</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div>
            <p className="font-medium text-muted-foreground">Customer</p>
            <p className="whitespace-pre-wrap">{trace.trigger.body}</p>
          </div>
          {trace.reply ? (
            <div>
              <p className="font-medium text-muted-foreground">Agent</p>
              <p className="whitespace-pre-wrap">{trace.reply.body}</p>
            </div>
          ) : (
            <p className="text-muted-foreground">No delivered reply.</p>
          )}
          {trace.errorCode ? <p className="text-destructive">Error: {trace.errorCode}</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Conversation window</CardTitle>
          <CardDescription>History carried into this turn (before trigger)</CardDescription>
        </CardHeader>
        <CardContent className="max-h-48 space-y-2 overflow-y-auto text-sm">
          {trace.windowMessages.length === 0 ? (
            <p className="text-muted-foreground">Empty window.</p>
          ) : (
            trace.windowMessages.map((m) => (
              <div key={m.id} className="rounded-md border p-2">
                <p className="text-xs text-muted-foreground">
                  {m.role} · {m.id}
                </p>
                <p className="whitespace-pre-wrap">{m.body}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Assembled prompt</CardTitle>
        </CardHeader>
        <CardContent className="max-h-64 space-y-2 overflow-y-auto text-sm">
          {trace.assembledPrompt ? (
            <>
              <p className="text-xs text-muted-foreground">System (truncated in UI if very long)</p>
              <p className="whitespace-pre-wrap rounded-md border p-2">{trace.assembledPrompt.systemPrompt}</p>
              {trace.assembledPrompt.messages.map((m, idx) => (
                <div key={idx} className="rounded-md border p-2">
                  <p className="text-xs font-medium text-muted-foreground">{m.role}</p>
                  <p className="whitespace-pre-wrap">{m.content}</p>
                </div>
              ))}
            </>
          ) : (
            <p className="text-muted-foreground">Not captured.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">CRM calls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!trace.crmCalls?.length ? (
            <p className="text-muted-foreground">None.</p>
          ) : (
            trace.crmCalls.map((call, idx) => (
              <div key={idx} className="rounded-md border p-2 font-mono text-xs">
                {call.method} {call.path} → {call.status} ({call.durationMs} ms)
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}