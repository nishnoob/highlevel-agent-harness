import { log } from "@/lib/logger";
import { isLangfuseObservabilityEnabled } from "@/lib/observability/config";

export async function withSpan<T>(
  name: string,
  attributes: Record<string, unknown>,
  fn: () => Promise<T>,
  enrich?: (result: T, durationMs: number) => Record<string, unknown> | void,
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

  return startActiveObservation(name, async (span) => {
    try {
      const result = await fn();
      const durationMs = Date.now() - startedAt;
      const extra = enrich?.(result, durationMs) ?? {};
      span.update({
        metadata: {
          ...attributes,
          ...extra,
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
  });
}
