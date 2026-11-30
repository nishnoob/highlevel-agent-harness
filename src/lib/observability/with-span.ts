import type { LangfuseObservationType, StartActiveObservationOpts } from "@langfuse/tracing";

import { log } from "@/lib/logger";
import { isLangfuseObservabilityEnabled } from "@/lib/observability/config";

export type { LangfuseObservationType };

export type WithSpanOptions = {
  asType?: LangfuseObservationType;
  model?: string;
  input?: unknown;
};

export type SpanObservationUpdate = {
  metadata?: Record<string, unknown>;
  input?: unknown;
  output?: unknown;
  usageDetails?: Record<string, number>;
};

function normalizeEnrich(
  extra: SpanObservationUpdate | Record<string, unknown> | void,
): SpanObservationUpdate {
  if (!extra) return {};
  if (
    "input" in extra ||
    "output" in extra ||
    "usageDetails" in extra ||
    ("metadata" in extra && typeof extra.metadata === "object")
  ) {
    return extra as SpanObservationUpdate;
  }
  return { metadata: extra as Record<string, unknown> };
}

export async function withSpan<T>(
  name: string,
  attributes: Record<string, unknown>,
  fn: () => Promise<T>,
  enrich?: (result: T, durationMs: number) => SpanObservationUpdate | Record<string, unknown> | void,
  options?: WithSpanOptions,
): Promise<T> {
  if (!isLangfuseObservabilityEnabled()) {
    return fn();
  }

  let startActiveObservation: typeof import("@langfuse/tracing").startActiveObservation;
  try {
    ({ startActiveObservation } = await import("@langfuse/tracing"));
  } catch (err) {
    log.warn("observability", "span unavailable", { name, err });
    return fn();
  }

  const startedAt = Date.now();
  const observationOptions: StartActiveObservationOpts | undefined = options?.asType
    ? { asType: options.asType }
    : undefined;

  return (await startActiveObservation(
    name,
    async (span) => {
      const bootstrap: Record<string, unknown> = {};
      if (options?.input !== undefined) {
        bootstrap.input = options.input;
      }
      if (options?.model) {
        bootstrap.model = options.model;
      }
      if (Object.keys(bootstrap).length > 0) {
        span.update(bootstrap);
      }

      try {
        const result = await fn();
        const durationMs = Date.now() - startedAt;
        const { metadata: enrichMetadata, input, output, usageDetails } = normalizeEnrich(
          enrich?.(result, durationMs),
        );

        span.update({
          ...(input !== undefined ? { input } : {}),
          ...(output !== undefined ? { output } : {}),
          ...(usageDetails !== undefined ? { usageDetails } : {}),
          metadata: {
            ...attributes,
            ...enrichMetadata,
            duration_ms: durationMs,
          },
        });
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        span.update({
          level: "ERROR",
          statusMessage: message,
          metadata: { ...attributes, duration_ms: Date.now() - startedAt },
        });
        throw err;
      }
    },
    observationOptions as StartActiveObservationOpts & { asType?: "span" },
  )) as T;
}