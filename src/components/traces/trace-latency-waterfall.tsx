import type { TraceTimings } from "@/lib/trace-types";

export function TraceLatencyWaterfall({ timings }: { timings: TraceTimings | null }) {
  if (!timings) {
    return <p className="text-sm text-muted-foreground">No timing data.</p>;
  }

  const segments = [
    { label: "Context", ms: timings.contextMs, color: "bg-sky-500" },
    { label: "LLM", ms: timings.llmMs, color: "bg-violet-500" },
    { label: "RAG", ms: timings.ragMs, color: "bg-amber-500" },
    { label: "Skills", ms: timings.skillsMs, color: "bg-emerald-500" },
    { label: "CRM send", ms: timings.crmSendMs, color: "bg-rose-500" },
  ].filter((s) => s.ms > 0);

  const total = Math.max(timings.totalMs, 1);

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Total {timings.totalMs} ms</p>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
        {segments.map((seg) => (
          <div
            key={seg.label}
            className={`${seg.color} h-full`}
            style={{ width: `${(seg.ms / total) * 100}%` }}
            title={`${seg.label}: ${seg.ms} ms`}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        {segments.map((seg) => (
          <li key={seg.label}>
            <span className="font-medium text-foreground">{seg.label}</span> {seg.ms} ms
          </li>
        ))}
      </ul>
    </div>
  );
}