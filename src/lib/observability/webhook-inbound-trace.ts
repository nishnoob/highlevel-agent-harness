import type { Context } from "@opentelemetry/api";

import { log } from "@/lib/logger";
import { isLangfuseObservabilityEnabled } from "@/lib/observability/config";

export type WebhookInboundTrace = {
  /** OTel context with the `webhook.inbound` root span active; children of it become part of the trace. */
  parentContext: Context | null;
  update: (attrs: Record<string, unknown>) => void;
  /** Sets the Langfuse session on the root, which is created before the conversation is known to propagateAttributes. */
  setSessionId: (sessionId: string) => void;
  /** Marks the root as handed to the background turn, so the webhook handler must not end it. */
  markScheduled: () => void;
  isScheduled: () => boolean;
  /** Idempotent: the first call ends the root observation. */
  end: (attrs?: Record<string, unknown>) => void;
};

const noopTrace: WebhookInboundTrace = {
  parentContext: null,
  update: () => undefined,
  setSessionId: () => undefined,
  markScheduled: () => undefined,
  isScheduled: () => false,
  end: () => undefined,
};

export async function startWebhookInboundTrace(params: { receivedAt: number }): Promise<WebhookInboundTrace> {
  if (!isLangfuseObservabilityEnabled()) {
    return noopTrace;
  }

  let startObservation: typeof import("@langfuse/tracing").startObservation;
  let context: typeof import("@opentelemetry/api").context;
  let ROOT_CONTEXT: typeof import("@opentelemetry/api").ROOT_CONTEXT;
  let trace: typeof import("@opentelemetry/api").trace;
  try {
    ({ startObservation } = await import("@langfuse/tracing"));
    ({ context, ROOT_CONTEXT, trace } = await import("@opentelemetry/api"));
  } catch (err) {
    log.warn("observability", "Langfuse tracing unavailable", { err });
    return noopTrace;
  }

  // Detach from any inbound request context so this is always a fresh root trace.
  const root = context.with(ROOT_CONTEXT, () =>
    startObservation("webhook.inbound", {
      metadata: { received_at: new Date(params.receivedAt).toISOString() },
    }),
  );

  let scheduled = false;
  let ended = false;

  return {
    parentContext: trace.setSpan(ROOT_CONTEXT, root.otelSpan),
    update: (attrs) => {
      if (!ended) root.update(attrs);
    },
    setSessionId: (sessionId) => {
      // Same OTel attribute that propagateAttributes({ sessionId }) writes ("session.id").
      if (!ended) root.otelSpan.setAttribute("session.id", sessionId);
    },
    markScheduled: () => {
      scheduled = true;
    },
    isScheduled: () => scheduled,
    end: (attrs) => {
      if (ended) return;
      ended = true;
      if (attrs) root.update(attrs);
      root.end();
    },
  };
}
