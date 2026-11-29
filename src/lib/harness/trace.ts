import type { AgentHarnessConfig } from "@/lib/agent/config-schemas";
import type { AssembledPromptTrace, CrmCallTrace, TraceTimings, TurnTrigger, WindowMessage } from "@/lib/trace-types";

export class TraceBuilder {
  private contextMs = 0;
  private llmMs = 0;
  private crmSendMs = 0;
  private crmCalls: CrmCallTrace[] = [];
  private windowSource: "trace" | "highlevel" = "trace";

  setContextMs(ms: number) {
    this.contextMs = ms;
  }

  setWindowSource(source: "trace" | "highlevel") {
    this.windowSource = source;
  }

  setLlmMs(ms: number) {
    this.llmMs = ms;
  }

  addCrmCall(call: CrmCallTrace) {
    this.crmCalls.push(call);
    this.crmSendMs += call.durationMs;
  }

  buildTimings(startedAt: number): TraceTimings {
    const totalMs = Date.now() - startedAt;
    return {
      contextMs: this.contextMs,
      promptMs: 0,
      llmMs: this.llmMs,
      ragMs: 0,
      skillsMs: 0,
      crmSendMs: this.crmSendMs,
      totalMs,
    };
  }

  getCrmCalls(): CrmCallTrace[] {
    return this.crmCalls;
  }

  getWindowSource(): "trace" | "highlevel" {
    return this.windowSource;
  }

  static buildAssembledPrompt(config: AgentHarnessConfig, messages: AssembledPromptTrace["messages"]): AssembledPromptTrace {
    return {
      systemPrompt: config.systemPrompt,
      messages,
    };
  }

  static modelMessagesToPromptTrace(
    messages: Array<{ role: string; content: unknown }>,
  ): AssembledPromptTrace["messages"] {
    return messages.map((m) => ({
      role: m.role,
      content:
        typeof m.content === "string"
          ? m.content
          : Array.isArray(m.content)
            ? JSON.stringify(m.content)
            : String(m.content ?? ""),
    }));
  }
}

export type PendingTraceSnapshot = {
  historyWindow: WindowMessage[];
  trigger: TurnTrigger;
  windowSource: "trace" | "highlevel";
  assembledPrompt: AssembledPromptTrace;
};