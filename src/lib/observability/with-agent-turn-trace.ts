import { log } from "@/lib/logger";
import { isLangfuseObservabilityEnabled } from "@/lib/observability/config";
import { flushLangfuseSpans } from "@/lib/observability/processor-ref";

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
  if (!isLangfuseObservabilityEnabled()) {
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
    return fn(noopHandle);
  }

  const handle: AgentTurnTraceHandle = { ...noopHandle };
  let rootObservation: { update: (attrs: Record<string, unknown>) => void; traceId: string } | null = null;

  handle.setOutput = (text) => {
    rootObservation?.update({ output: text });
  };
  handle.markError = (errorCode) => {
    rootObservation?.update({
      level: "ERROR",
      statusMessage: errorCode,
      metadata: { error_code: errorCode },
    });
  };

  try {
    // Detach from any inbound HTTP request context (e.g. an unsampled webhook
    // `traceparent` inherited by Next.js `after()`) so every agent turn starts
    // its own fresh, sampled root trace in Langfuse.
    return (await context.with(ROOT_CONTEXT, () =>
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
    await flushLangfuseSpans();
  }
}