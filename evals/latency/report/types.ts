import type { NoToolRunResults } from "../../no-tool/report/types";

export const LATENCY_TARGETS_MS = { p50: 3000, p95: 6000 } as const;

export type LatencyProviderRow = {
  provider: string;
  model: string;
  latency: {
    n: number;
    p50: number | null;
    p95: number | null;
    mean: number | null;
    max: number | null;
  };
  slo: { p50Pass: boolean | null; p95Pass: boolean | null };
};

export type LatencyTurnRow = {
  caseId: string;
  provider: string;
  webhookToSendMs: number | null;
  qualityPass: boolean;
  infraError: boolean;
};

export type LatencyRunMetadata = {
  runId: string;
  timestamp: string;
  sourceSuite: "no-tool";
  git: NoToolRunResults["metadata"]["git"];
  dataset: Pick<NoToolRunResults["metadata"]["dataset"], "sha256" | "caseCount">;
  providers: { provider: string; model: string }[];
  measure:
    | "webhook_events.created_at -> agent reply messages.created_at"
    | (string & {});
  note: string;
  sloTargets: { p50Ms: number; p95Ms: number };
};

export type LatencyRunResults = {
  schemaVersion: 1;
  metadata: LatencyRunMetadata;
  providers: LatencyProviderRow[];
  turns: LatencyTurnRow[];
};