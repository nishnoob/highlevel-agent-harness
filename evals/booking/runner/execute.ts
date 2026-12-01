import type { ProviderId } from "../../core/types";
import type { BookingCase, BookingRunExecution, BookingTurn } from "../types";

import { withAgentConfig } from "../../retrieval/runner/config-switch";
import type { ProviderTarget } from "../../retrieval/runner/providers";

import { runBookingPreflight } from "./preflight";
import { runBookingCase } from "./run-case";
import type { EvalContext } from "../../retrieval/runner/setup";

export const EVAL_TEMPERATURE = 0;

export type PreflightCheck = { name: string; ok: boolean; detail: string };

export type BookingPreflightReport = {
  checks: PreflightCheck[];
  ctx: EvalContext | null;
  warmup: { messageId: string; webhookMs: number; runStatus: string } | null;
  mainCalendarId?: string | null;
  emptyCalendarId?: string | null;
  timezone?: string;
  contact?: { id: string; name: string; email: string } | null;
  skill?: { enabled: boolean; instructionsSha256: string | null } | null;
};

export class PreflightError extends Error {
  readonly report: BookingPreflightReport;
  constructor(message: string, report: BookingPreflightReport) {
    super(message);
    this.name = "PreflightError";
    this.report = report;
  }
}

/** Re-export for preflight warmup timeout (same as handover). */
export { WEBHOOK_TIMEOUT_MS } from "./run-case";

export type BookingProgressEvent = {
  provider: string;
  caseId: string;
  done: number;
  total: number;
  turn: BookingTurn;
};

function progressLine(e: BookingProgressEvent): string {
  const t = e.turn;
  const ms = t.steps.at(-1)?.latency.turnMs ?? t.steps.at(-1)?.latency.webhookToSendMs;
  const stepsDone = t.steps.length;
  const label = t.status === "completed" && !t.infraError ? "ok" : `${t.status}${t.infraError ? " (infra)" : ""}`;
  return `[${e.provider}] ${e.caseId} (${stepsDone} steps) ... ${label}${ms != null ? ` ${(ms / 1000).toFixed(1)}s` : ""}  (${e.done}/${e.total})`;
}

export async function executeBookingRun(input: {
  cases: BookingCase[];
  providers: ProviderTarget[];
  runId: string;
  onProgress?: (event: BookingProgressEvent) => void;
}): Promise<BookingRunExecution> {
  const { cases, providers, runId, onProgress } = input;

  const preflight = await runBookingPreflight(runId);
  const ctx = preflight.ctx!;
  const mainCalendarId = preflight.mainCalendarId!;
  const emptyCalendarId = preflight.emptyCalendarId!;
  const rivalContactId = process.env.EVAL_BOOKING_RIVAL_CONTACT_ID!.trim();
  const contact = preflight.contact!;
  const skill = preflight.skill!;

  const turns: BookingTurn[] = [];
  const total = cases.length * providers.length;

  for (const target of providers) {
    await withAgentConfig(
      { provider: target.provider as ProviderId, model: target.model, temperature: EVAL_TEMPERATURE },
      async () => {
        for (const evalCase of cases) {
          const turn = await runBookingCase({
            case: evalCase,
            provider: target.provider as ProviderId,
            model: target.model,
            runId,
            ctx,
            mainCalendarId,
            emptyCalendarId,
            rivalContactId,
          });
          turns.push(turn);
          const event: BookingProgressEvent = {
            provider: target.provider,
            caseId: evalCase.id,
            done: turns.length,
            total,
            turn,
          };
          console.log(progressLine(event));
          onProgress?.(event);
        }
      },
    );
  }

  return {
    turns,
    calendars: { mainCalendarId, emptyCalendarId },
    timezone: preflight.timezone,
    contact,
    skill: {
      enabled: skill.enabled,
      instructionsSha256: skill.instructionsSha256,
    },
  };
}