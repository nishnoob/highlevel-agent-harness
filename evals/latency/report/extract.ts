import { percentile } from "../../core/metrics";
import type { LatencyBlock, LatencyProviderRow, LatencySuiteId, LatencyTurnRow, SuiteLatencySection } from "./types";
import { LATENCY_TARGETS_MS } from "./types";

type RawProvider = {
  provider: string;
  model: string;
  latency?: Partial<LatencyBlock> & { p50?: number | null; p95?: number | null; n?: number };
};

type RawCase = {
  case?: { id?: string };
  passed?: boolean;
  turn?: {
    provider?: string;
    infraError?: boolean;
    latency?: { webhookToSendMs?: number | null; turnMs?: number | null };
    steps?: Array<{
      stepIndex?: number;
      latency?: { webhookToSendMs?: number | null; turnMs?: number | null };
    }>;
  };
};

type RawResults = {
  metadata?: { runId?: string };
  providers?: RawProvider[];
  cases?: RawCase[];
};

function sloPass(ms: number | null, target: number): boolean | null {
  if (ms === null) return null;
  return ms <= target;
}

function blockFromValues(values: number[]): LatencyBlock {
  if (values.length === 0) {
    return { n: 0, p50: null, p95: null, mean: null, max: null };
  }
  return {
    n: values.length,
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    max: Math.max(...values),
  };
}

function providerRow(provider: string, model: string, latency: LatencyBlock): LatencyProviderRow {
  return {
    provider,
    model,
    latency,
    slo: {
      p50Pass: sloPass(latency.p50, LATENCY_TARGETS_MS.p50),
      p95Pass: sloPass(latency.p95, LATENCY_TARGETS_MS.p95),
    },
  };
}

function mergeProviderLatency(stored: RawProvider["latency"], recomputed: LatencyBlock): LatencyBlock {
  if (recomputed.n > 0) return recomputed;
  if (!stored) return { n: 0, p50: null, p95: null, mean: null, max: null };
  return {
    n: stored.n ?? 0,
    p50: stored.p50 ?? null,
    p95: stored.p95 ?? null,
    mean: stored.mean ?? null,
    max: stored.max ?? null,
  };
}

function extractSingleTurnSamples(cases: RawCase[]): { byProvider: Map<string, number[]>; turns: LatencyTurnRow[] } {
  const byProvider = new Map<string, number[]>();
  const turns: LatencyTurnRow[] = [];
  for (const cr of cases) {
    const turn = cr.turn;
    if (!turn?.provider) continue;
    const infra = Boolean(turn.infraError);
    const ms = infra ? null : (turn.latency?.webhookToSendMs ?? null);
    turns.push({
      caseId: cr.case?.id ?? "unknown",
      provider: turn.provider,
      webhookToSendMs: ms,
      qualityPass: Boolean(cr.passed),
      infraError: infra,
    });
    if (!infra && ms !== null) {
      const list = byProvider.get(turn.provider) ?? [];
      list.push(ms);
      byProvider.set(turn.provider, list);
    }
  }
  return { byProvider, turns };
}

function extractBookingStepSamples(cases: RawCase[]): { byProvider: Map<string, number[]>; turns: LatencyTurnRow[] } {
  const byProvider = new Map<string, number[]>();
  const turns: LatencyTurnRow[] = [];
  for (const cr of cases) {
    const turn = cr.turn;
    if (!turn?.provider) continue;
    const infra = Boolean(turn.infraError);
    const steps = turn.steps ?? [];
    for (const step of steps) {
      const ms = infra ? null : (step.latency?.turnMs ?? step.latency?.webhookToSendMs ?? null);
      turns.push({
        caseId: cr.case?.id ?? "unknown",
        provider: turn.provider,
        webhookToSendMs: ms,
        qualityPass: Boolean(cr.passed),
        infraError: infra,
        stepIndex: step.stepIndex,
      });
      if (!infra && ms !== null) {
        const list = byProvider.get(turn.provider) ?? [];
        list.push(ms);
        byProvider.set(turn.provider, list);
      }
    }
  }
  return { byProvider, turns };
}

const SUITE_META: Record<
  LatencySuiteId,
  { unit: "turn" | "step"; note: string; extract: typeof extractSingleTurnSamples }
> = {
  retrieval: {
    unit: "turn",
    note: "Single-turn agent replies (often with tools).",
    extract: extractSingleTurnSamples,
  },
  "no-tool": {
    unit: "turn",
    note: "Harness floor: one generation + HighLevel send, zero tools.",
    extract: extractSingleTurnSamples,
  },
  handover: {
    unit: "turn",
    note: "Single-turn (and follow-up mute probes excluded from latency samples here).",
    extract: extractSingleTurnSamples,
  },
  booking: {
    unit: "step",
    note: "Per conversation step (turnMs preferred, else webhook→reply).",
    extract: extractBookingStepSamples,
  },
};

export function extractSuiteLatency(input: {
  suite: LatencySuiteId;
  runId: string;
  sourcePath: string;
  raw: RawResults;
}): SuiteLatencySection {
  const meta = SUITE_META[input.suite];
  const cases = input.raw.cases ?? [];
  const { byProvider, turns } = meta.extract(cases);
  const providers = (input.raw.providers ?? []).map((p) => {
    const recomputed = blockFromValues(byProvider.get(p.provider) ?? []);
    return providerRow(p.provider, p.model, mergeProviderLatency(p.latency, recomputed));
  });

  return {
    suite: input.suite,
    runId: input.runId || input.raw.metadata?.runId || "unknown",
    sourcePath: input.sourcePath,
    unit: meta.unit,
    note: meta.note,
    providers,
    turns,
  };
}