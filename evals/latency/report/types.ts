export const LATENCY_TARGETS_MS = { p50: 3000, p95: 6000 } as const;

export const LATENCY_SUITE_IDS = ["retrieval", "no-tool", "handover", "booking"] as const;
export type LatencySuiteId = (typeof LATENCY_SUITE_IDS)[number];

export type LatencyBlock = {
  n: number;
  p50: number | null;
  p95: number | null;
  mean: number | null;
  max: number | null;
};

export type LatencyProviderRow = {
  provider: string;
  model: string;
  latency: LatencyBlock;
  slo: { p50Pass: boolean | null; p95Pass: boolean | null };
};

export type LatencyTurnRow = {
  caseId: string;
  provider: string;
  webhookToSendMs: number | null;
  qualityPass: boolean;
  infraError: boolean;
  stepIndex?: number;
};

export type SuiteLatencySection = {
  suite: LatencySuiteId;
  runId: string;
  sourcePath: string;
  /** What one latency sample represents. Booking uses per-step samples. */
  unit: "turn" | "step";
  note: string;
  providers: LatencyProviderRow[];
  turns: LatencyTurnRow[];
};

export type LatencySourceRef = {
  suite: LatencySuiteId;
  runId: string;
  path: string;
};

export type LatencyRunMetadata = {
  runId: string;
  timestamp: string;
  sources: LatencySourceRef[];
  measure: string;
  note: string;
  sloTargets: { p50Ms: number; p95Ms: number };
};

export type LatencyRunResults = {
  schemaVersion: 2;
  metadata: LatencyRunMetadata;
  suites: SuiteLatencySection[];
};