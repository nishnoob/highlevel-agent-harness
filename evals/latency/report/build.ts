import { getGitInfo } from "../../retrieval/report/git-info";
import type { LatencyRunResults, LatencySourceRef, SuiteLatencySection } from "./types";
import { LATENCY_TARGETS_MS } from "./types";

export function buildCrossSuiteLatencyResults(input: {
  suites: SuiteLatencySection[];
  sources: LatencySourceRef[];
}): LatencyRunResults {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const sha = (getGitInfo().commit ?? "nogit").slice(0, 7);

  return {
    schemaVersion: 2,
    metadata: {
      runId: `${stamp}-${sha}`,
      timestamp: now.toISOString(),
      sources: input.sources,
      measure: "webhook_events.created_at -> agent reply messages.created_at (booking: turnMs ?? webhookToSendMs per step)",
      note: "Cross-suite harness latency. Assignment SLO p50 ≤ 3s / p95 ≤ 6s is the no-tool floor target; other suites are slower when tools or multi-step flows run.",
      sloTargets: { p50Ms: LATENCY_TARGETS_MS.p50, p95Ms: LATENCY_TARGETS_MS.p95 },
    },
    suites: input.suites,
  };
}