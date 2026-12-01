import type { NoToolRunResults } from "../../no-tool/report/types";
import { LATENCY_TARGETS_MS, type LatencyRunResults, type LatencyProviderRow } from "./types";

function sloPass(ms: number | null, target: number): boolean | null {
  if (ms === null) return null;
  return ms <= target;
}

export function buildLatencyResults(source: NoToolRunResults): LatencyRunResults {
  const providers: LatencyProviderRow[] = source.providers.map((p) => ({
    provider: p.provider,
    model: p.model,
    latency: { ...p.latency },
    slo: {
      p50Pass: sloPass(p.latency.p50, LATENCY_TARGETS_MS.p50),
      p95Pass: sloPass(p.latency.p95, LATENCY_TARGETS_MS.p95),
    },
  }));

  const turns = source.cases.map((cr) => ({
    caseId: cr.case.id,
    provider: cr.turn.provider,
    webhookToSendMs: cr.turn.infraError ? null : cr.turn.latency.webhookToSendMs,
    qualityPass: cr.passed,
    infraError: cr.turn.infraError,
  }));

  return {
    schemaVersion: 1,
    metadata: {
      runId: source.metadata.runId,
      timestamp: source.metadata.timestamp,
      sourceSuite: "no-tool",
      git: source.metadata.git,
      dataset: {
        sha256: source.metadata.dataset.sha256,
        caseCount: source.metadata.dataset.caseCount,
      },
      providers: source.metadata.providers,
      measure: "webhook_events.created_at -> agent reply messages.created_at",
      note: source.metadata.server.note,
      sloTargets: { p50Ms: LATENCY_TARGETS_MS.p50, p95Ms: LATENCY_TARGETS_MS.p95 },
    },
    providers,
    turns,
  };
}