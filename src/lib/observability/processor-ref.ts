import type { LangfuseSpanProcessor } from "@langfuse/otel";

import { log } from "@/lib/logger";

// instrumentation.ts and route handlers can be bundled as separate module
// instances, so the processor is shared through globalThis.
const globalForLangfuse = globalThis as unknown as {
  langfuseSpanProcessor?: LangfuseSpanProcessor;
};

export function setLangfuseSpanProcessor(processor: LangfuseSpanProcessor): void {
  globalForLangfuse.langfuseSpanProcessor = processor;
}

export async function flushLangfuseSpans(): Promise<void> {
  const spanProcessor = globalForLangfuse.langfuseSpanProcessor;
  if (!spanProcessor) {
    log.warn("observability", "no span processor registered; nothing to flush");
    return;
  }
  try {
    await spanProcessor.forceFlush();
  } catch (err) {
    log.warn("observability", "Langfuse flush failed", { err });
  }
}
