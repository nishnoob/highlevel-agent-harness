import { LangfuseSpanProcessor } from "@langfuse/otel";
import { LangfuseVercelAiSdkIntegration } from "@langfuse/vercel-ai-sdk";
import { node, NodeSDK } from "@opentelemetry/sdk-node";
import { registerTelemetry } from "ai";

import { log } from "@/lib/logger";
import { isLangfuseObservabilityEnabled } from "@/lib/observability/config";
import { setLangfuseSpanProcessor } from "@/lib/observability/processor-ref";

export function registerNodeInstrumentation() {
  if (!isLangfuseObservabilityEnabled()) return;

  try {
    const spanProcessor = new LangfuseSpanProcessor({
      exportMode: "immediate",
    });
    setLangfuseSpanProcessor(spanProcessor);

    // We only ship traces; stop NodeSDK from starting default metric/log exporters.
    process.env.OTEL_METRICS_EXPORTER ??= "none";
    process.env.OTEL_LOGS_EXPORTER ??= "none";

    // Always sample locally so inbound third-party webhooks carrying an unsampled
    // W3C `traceparent` (...-00) cannot suppress our spans via ParentBasedSampler.
    const sdk = new NodeSDK({
      sampler: new node.AlwaysOnSampler(),
      spanProcessors: [spanProcessor],
    });
    sdk.start();

    registerTelemetry(new LangfuseVercelAiSdkIntegration());
  } catch (err) {
    log.warn("instrumentation", "Langfuse bootstrap failed", { err });
  }
}
