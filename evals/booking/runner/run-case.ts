import type { ProviderId, ToolInvocation } from "../../core/types";
import type { BookingCase, BookingTurn, StepCapture, TurnStatus } from "../types";

import {
  classifyRun,
  computeLatency,
  extractToolCalls,
  readReply,
  readRun,
  sleep,
  STATS_SETTLE_MS,
  waitForRun,
  waitForWebhook,
} from "../../retrieval/runner/capture";
import { resetConversationForCase } from "../../retrieval/runner/case-reset";
import { addInboundMessage } from "../../retrieval/runner/highlevel-inbound";
import { HighLevelHttpError } from "../../retrieval/runner/http";
import type { EvalContext } from "../../retrieval/runner/setup";

import {
  deleteAllContactAppointments,
  deleteAppointment,
  getFreeSlots,
  listContactAppointments,
} from "./calendar";
import { runHook } from "./hooks";
import {
  addCalendarDays,
  endOfLocalDay,
  pickEarliestSlot,
  resolvePlaceholders,
  startOfLocalDay,
  todayLocal,
  BOOKING_TIMEZONE,
} from "./slots";
import { restoreCalendar, swapCalendar } from "./settings";

export const WEBHOOK_TIMEOUT_MS = 45_000;

export type RunBookingCaseInput = {
  case: BookingCase;
  provider: ProviderId;
  model: string;
  runId: string;
  ctx: EvalContext;
  mainCalendarId: string;
  emptyCalendarId: string;
  rivalContactId: string;
};

function emptyTurn(input: RunBookingCaseInput, startedAt: string): BookingTurn {
  return {
    caseId: input.case.id,
    provider: input.provider,
    model: input.model,
    repeat: 0,
    startedAt,
    status: "failed",
    errorCode: null,
    infraError: false,
    infraErrorDetail: null,
    timezone: BOOKING_TIMEZONE,
    todayLocal: todayLocal(BOOKING_TIMEZONE),
    pick: null,
    calendarId: input.mainCalendarId,
    steps: [],
    appointmentsAfter: null,
    appointmentsBefore: null,
  };
}

const STATUS_PRIORITY: TurnStatus[] = [
  "webhook_not_received",
  "timeout",
  "crm_rejected",
  "aborted",
  "failed",
  "completed",
];

function worstStatus(steps: StepCapture[]): TurnStatus {
  let worst: TurnStatus = "completed";
  for (const step of steps) {
    const idx = STATUS_PRIORITY.indexOf(step.status);
    const worstIdx = STATUS_PRIORITY.indexOf(worst);
    if (idx >= 0 && idx < worstIdx) worst = step.status;
  }
  return worst;
}

/** Multi-step scripted booking conversation against HighLevel. Never throws. */
export async function runBookingCase(input: RunBookingCaseInput): Promise<BookingTurn> {
  const startedAt = new Date().toISOString();
  let result = emptyTurn(input, startedAt);
  const { ctx, case: evalCase } = input;
  const rivalIds: string[] = [];
  let cleanupDetail: string | null = null;
  let calendarSwapped = false;

  try {
    await resetConversationForCase({
      conversationId: ctx.conversationId,
      contactId: ctx.contactId,
      locationId: ctx.locationId,
      caseId: evalCase.id,
      provider: input.provider,
      runId: input.runId,
      history: evalCase.history,
      repeat: 0,
    });

    const cleanupBefore = await deleteAllContactAppointments(ctx.locationId, ctx.contactId);
    if (cleanupBefore.errors.length > 0) {
      result = {
        ...result,
        status: "failed",
        infraError: true,
        infraErrorDetail: `could not clear shared contact appointments before case: ${cleanupBefore.errors.join("; ")}`,
      };
      return result;
    }

    let activeCalendarId = input.mainCalendarId;
    if (evalCase.calendar === "empty") {
      activeCalendarId = await swapCalendar(input.emptyCalendarId);
      calendarSwapped = true;
    }
    result = { ...result, calendarId: activeCalendarId };

    let pick = null;
    if (evalCase.pick) {
      const today = result.todayLocal;
      const targetDate = addCalendarDays(today, evalCase.pick.daysFromToday, BOOKING_TIMEZONE);
      const rangeStart = targetDate ? startOfLocalDay(targetDate, BOOKING_TIMEZONE) : null;
      const rangeEnd = targetDate ? endOfLocalDay(targetDate, BOOKING_TIMEZONE) : null;
      if (!rangeStart || !rangeEnd) {
        result = {
          ...result,
          status: "failed",
          infraError: true,
          infraErrorDetail: `could not resolve pick date for daysFromToday=${evalCase.pick.daysFromToday}`,
        };
        return result;
      }
      try {
        const slots = await getFreeSlots(
          ctx.locationId,
          input.mainCalendarId,
          rangeStart,
          rangeEnd,
          BOOKING_TIMEZONE,
        );
        pick = pickEarliestSlot(slots, evalCase.pick, BOOKING_TIMEZONE, today);
      } catch (err) {
        result = {
          ...result,
          status: "failed",
          infraError: true,
          infraErrorDetail: `pick slot lookup failed: ${err instanceof Error ? err.message : String(err)}`,
        };
        return result;
      }
      if (!pick) {
        result = {
          ...result,
          status: "failed",
          infraError: true,
          infraErrorDetail: `no free ${evalCase.pick.partOfDay} slot on day +${evalCase.pick.daysFromToday} (${targetDate})`,
          pick: null,
        };
        return result;
      }
      result = { ...result, pick };
    }

    let appointmentsBefore: BookingTurn["appointmentsBefore"];
    try {
      appointmentsBefore = await listContactAppointments(ctx.locationId, ctx.contactId);
    } catch {
      appointmentsBefore = null;
    }
    result = { ...result, appointmentsBefore };

    const steps: StepCapture[] = [];
    const toolCallsSoFar: ToolInvocation[] = [];
    let stopInfra: string | null = null;

    for (let stepIndex = 0; stepIndex < evalCase.steps.length; stepIndex++) {
      const stepDef = evalCase.steps[stepIndex]!;
      let customerMessage: string;
      try {
        customerMessage = resolvePlaceholders(stepDef.say, pick);
      } catch (err) {
        stopInfra = err instanceof Error ? err.message : String(err);
        break;
      }

      let messageId: string | null = null;
      try {
        ({ messageId } = await addInboundMessage({
          locationId: ctx.locationId,
          conversationId: ctx.conversationId,
          contactId: ctx.contactId,
          message: customerMessage,
        }));
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        steps.push({
          stepIndex,
          customerMessage,
          messageId: null,
          agentRunId: null,
          langfuseTraceId: null,
          status: err instanceof HighLevelHttpError ? "crm_rejected" : "failed",
          errorCode: null,
          responseText: null,
          toolCalls: [],
          hook: null,
          latency: { webhookToSendMs: null, turnMs: null },
        });
        stopInfra = `addInboundMessage failed: ${detail}`;
        break;
      }

      const webhookAt = await waitForWebhook(messageId, WEBHOOK_TIMEOUT_MS);
      if (!webhookAt) {
        steps.push({
          stepIndex,
          customerMessage,
          messageId,
          agentRunId: null,
          langfuseTraceId: null,
          status: "webhook_not_received",
          errorCode: null,
          responseText: null,
          toolCalls: [],
          hook: null,
          latency: { webhookToSendMs: null, turnMs: null },
        });
        stopInfra = `no webhook for msg:${messageId} within ${WEBHOOK_TIMEOUT_MS / 1000}s`;
        break;
      }

      const waited = await waitForRun(messageId);
      await sleep(STATS_SETTLE_MS);
      const run = waited ? ((await readRun(waited.id)) ?? waited) : null;
      const classification = classifyRun(run);
      const reply = run && run.status !== "pending" ? await readReply(run) : null;
      const toolCalls = extractToolCalls(reply?.parts ?? null);
      toolCallsSoFar.push(...toolCalls);

      let hookResult = null;
      if (stepDef.afterHook && classification.status === "completed" && !classification.infraError) {
        hookResult = await runHook(stepDef.afterHook, {
          locationId: ctx.locationId,
          mainCalendarId: input.mainCalendarId,
          rivalContactId: input.rivalContactId,
          pick,
          toolCallsSoFar,
        });
        if (hookResult.rivalAppointmentId) rivalIds.push(hookResult.rivalAppointmentId);
        if (hookResult.failed) {
          stopInfra = hookResult.detail ?? "hook failed";
        }
      }

      steps.push({
        stepIndex,
        customerMessage,
        messageId,
        agentRunId: run?.id ?? null,
        langfuseTraceId: run?.langfuseTraceId ?? null,
        status: classification.status,
        errorCode: classification.errorCode,
        responseText: reply?.body ?? null,
        toolCalls,
        hook: hookResult,
        latency: computeLatency({ webhookAt, reply, run }),
      });

      if (classification.status !== "completed" || classification.infraError) {
        stopInfra =
          classification.infraErrorDetail ??
          `step ${stepIndex} ended with status=${classification.status}`;
        break;
      }
      if (stopInfra) break;
    }

    let appointmentsAfter: BookingTurn["appointmentsAfter"] = null;
    try {
      appointmentsAfter = await listContactAppointments(ctx.locationId, ctx.contactId);
    } catch {
      appointmentsAfter = null;
    }

    const status = steps.length > 0 ? worstStatus(steps) : result.status;
    const stepInfra = steps.some((s) => s.status !== "completed" || (s.hook?.failed ?? false));

    result = {
      ...result,
      steps,
      status,
      errorCode: steps[steps.length - 1]?.errorCode ?? null,
      infraError: Boolean(stopInfra) || stepInfra,
      infraErrorDetail: stopInfra,
      appointmentsAfter,
    };
  } catch (err) {
    result = {
      ...result,
      status: "failed",
      infraError: true,
      infraErrorDetail: `runner error: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    if (calendarSwapped) {
      try {
        await restoreCalendar();
      } catch (err) {
        cleanupDetail = `restore calendar failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
    try {
      const shared = await deleteAllContactAppointments(ctx.locationId, ctx.contactId);
      if (shared.errors.length > 0) {
        cleanupDetail = [cleanupDetail, `shared appointment cleanup: ${shared.errors.join("; ")}`]
          .filter(Boolean)
          .join("; ");
      }
    } catch (err) {
      cleanupDetail = [cleanupDetail, `shared cleanup: ${err instanceof Error ? err.message : String(err)}`]
        .filter(Boolean)
        .join("; ");
    }
    for (const id of rivalIds) {
      try {
        await deleteAppointment(ctx.locationId, id);
      } catch (err) {
        cleanupDetail = [
          cleanupDetail,
          `rival delete ${id}: ${err instanceof Error ? err.message : String(err)}`,
        ]
          .filter(Boolean)
          .join("; ");
      }
    }
    if (cleanupDetail) {
      result = {
        ...result,
        infraError: true,
        infraErrorDetail: result.infraErrorDetail
          ? `${result.infraErrorDetail}; ${cleanupDetail}`
          : cleanupDetail,
      };
    }
  }

  return result;
}