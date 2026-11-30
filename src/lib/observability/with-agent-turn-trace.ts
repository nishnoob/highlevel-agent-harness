import { log } from "@/lib/logger";
import { isLangfuseObservabilityEnabled } from "@/lib/observability/config";
import { flushLangfuseSpans } from "@/lib/observability/processor-ref";
import type { WebhookInboundTrace } from "@/lib/observability/webhook-inbound-trace";

export type AgentTurnTraceHandle = {
  traceId: string | null;
  setOutput: (text: string) => void;
  markError: (errorCode: string) => void;
};

export type WithAgentTurnTraceParams = {
  conversationId: string;
  agentRunId: string;
  contactId: string;
  locationId: string;
  triggerMessageId: string;
  windowVersion: number;
  triggerText: string;
  /** Root `webhook.inbound` observation. When present, `agent.turn` nests under it and the root ends with the turn. */
  inbound?: WebhookInboundTrace;
};

const noopHandle: AgentTurnTraceHandle = {
  traceId: null,
  setOutput: () => undefined,
  markError: () => undefined,
};

export async function withAgentTurnTrace<T>(
  params: WithAgentTurnTraceParams,
  fn: (handle: AgentTurnTraceHandle) => Promise<T>,
): Promise<T> {
  const inbound = params.inbound;

  if (!isLangfuseObservabilityEnabled()) {
    inbound?.end();
    return fn(noopHandle);
  }

  let propagateAttributes: typeof import("@langfuse/tracing").propagateAttributes;
  let startActiveObservation: typeof import("@langfuse/tracing").startActiveObservation;
  let context: typeof import("@opentelemetry/api").context;
  let ROOT_CONTEXT: typeof import("@opentelemetry/api").ROOT_CONTEXT;
  try {
    ({ propagateAttributes, startActiveObservation } = await import("@langfuse/tracing"));
    ({ context, ROOT_CONTEXT } = await import("@opentelemetry/api"));
  } catch (err) {
    log.warn("observability", "Langfuse tracing unavailable", { err });
    inbound?.end();
    return fn(noopHandle);
  }

  const handle: AgentTurnTraceHandle = { ...noopHandle };
  let rootObservation: { update: (attrs: Record<string, unknown>) => void; traceId: string } | null = null;

  handle.setOutput = (text) => {
    rootObservation?.update({ output: text });
    inbound?.update({ output: text });
  };
  handle.markError = (errorCode) => {
    const errorAttrs = {
      level: "ERROR",
      statusMessage: errorCode,
      metadata: { error_code: errorCode },
    };
    rootObservation?.update(errorAttrs);
    inbound?.update(errorAttrs);
  };

  inbound?.setSessionId(params.conversationId);
  inbound?.update({
    input: params.triggerText,
    metadata: {
      agent_run_id: params.agentRunId,
      conversation_id: params.conversationId,
      contact_id: params.contactId,
      location_id: params.locationId,
      trigger_message_id: params.triggerMessageId,
    },
  });

  try {
    // Without an inbound root, detach from any inbound HTTP request context (e.g. an unsampled
    // webhook `traceparent` inherited by Next.js `after()`) so the turn starts its own fresh,
    // sampled root trace. With an inbound root, nest under it so the trace starts at webhook receipt.
    const parentContext = inbound?.parentContext ?? ROOT_CONTEXT;
    return (await context.with(parentContext, () =>
      startActiveObservation(
        "agent.turn",
        async (observation) => {
          rootObservation = observation;
          observation.update({ input: params.triggerText });
          handle.traceId = observation.traceId;
          return propagateAttributes(
            {
              sessionId: params.conversationId,
              metadata: {
                agent_run_id: params.agentRunId,
                contact_id: params.contactId,
                location_id: params.locationId,
                trigger_message_id: params.triggerMessageId,
                window_version: params.windowVersion,
              },
            },
            async () => fn(handle),
          );
        },
        { asType: "agent" },
      ),
    )) as T;
  } finally {
    inbound?.end();
    await flushLangfuseSpans();
  }
}
