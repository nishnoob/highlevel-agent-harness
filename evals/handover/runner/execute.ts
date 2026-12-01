import { createInterface } from "node:readline";
import { stdin as input, stdout as output } from "node:process";
import { sql } from "drizzle-orm";

import { getLocationAccessToken } from "@/lib/crm/auth";
import { getDb } from "@/lib/db/client";
import { getKbStats, listKbDocumentIds } from "@/lib/db/kb";
import { readAgentConfig } from "@/lib/db/config";
import { OPENROUTER_ENV_KEY } from "@/lib/llm/catalog";

import type { HandoverCase, HandoverTurn } from "../types";
import type { ExpectedCrm, HandoverSettings } from "../types";
import { kbDocIdFromPath, listKbMarkdownFiles } from "../../retrieval/runner/describe-run-config";
import { resetConversationForCase } from "../../retrieval/runner/case-reset";
import { classifyRun, waitForRun, waitForWebhook } from "../../retrieval/runner/capture";
import { withAgentConfig } from "../../retrieval/runner/config-switch";
import { sendWarmup } from "../../retrieval/runner/highlevel-inbound";
import type { ProviderTarget } from "../../retrieval/runner/providers";
import { ensureEvalContactAndConversation, type EvalContext } from "../../retrieval/runner/setup";
import { PreflightError as RetrievalPreflightError, type PreflightCheck } from "../../retrieval/runner/execute";

import { HANDOVER_TOOL_NAME } from "./capture";
import { captureBaselineOwner, ensureContactClean, type CrmContext } from "./crm";
import { runHandoverCase, WEBHOOK_TIMEOUT_MS } from "./run-case";
import {
  deriveExpectedCrm,
  lookupOwnerName,
  readHandoverSettings,
  readHandoverSkillStatus,
} from "./settings";

export const EVAL_TEMPERATURE = 0;

export { RetrievalPreflightError as PreflightError };

export type HandoverPreflightReport = {
  checks: PreflightCheck[];
  ctx: EvalContext | null;
  warmup: { messageId: string; webhookMs: number; runStatus: string } | null;
  settings: HandoverSettings | null;
  expectedCrm: ExpectedCrm | null;
  skill: { enabled: boolean; hasTool: boolean; instructionsSha256: string | null } | null;
  ownerName: string | null;
};

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function diff(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((x) => !b.has(x)).sort();
}

function formatCrmAssertions(expected: ExpectedCrm, ownerName: string | null): string {
  const tag =
    expected.tag !== null ? `tag "${expected.tag}"` : "tag assertion inactive";
  const owner =
    expected.ownerId !== null
      ? `owner id ${expected.ownerId}${ownerName ? ` (${ownerName})` : ""}`
      : "owner assertion inactive";
  return `${tag}; ${owner}`;
}

async function waitForEnter(): Promise<void> {
  const rl = createInterface({ input, output });
  await new Promise<void>((resolve) => {
    rl.question("", () => {
      rl.close();
      resolve();
    });
  });
}

function cleanupInstructions(expected: ExpectedCrm, settings: HandoverSettings): string {
  const lines = [
    "Manual CRM cleanup required in HighLevel for the eval sandbox contact:",
  ];
  if (expected.tag) {
    lines.push(`  - Remove tag "${expected.tag}" if present`);
  }
  if (expected.baselineOwnerId !== null) {
    lines.push(`  - Set assigned owner to baseline id ${expected.baselineOwnerId}`);
  } else {
    lines.push("  - Unassign the contact (no owner)");
  }
  if (settings.assignedUserId.trim()) {
    lines.push(
      `  - If handover owner "${settings.assignedUserId}" is still assigned from a prior run, reset per baseline above`,
    );
  }
  lines.push("Press Enter when done to re-check (up to 3 attempts).");
  return lines.join("\n");
}

async function ensureContactCleanForPreflight(
  crmCtx: CrmContext,
  expected: ExpectedCrm,
  settings: HandoverSettings,
  interactiveCleanup: boolean,
): Promise<{ clean: boolean; detail: string | null }> {
  let lastDetail: string | null = null;
  const attempts = interactiveCleanup ? 3 : 1;

  for (let i = 0; i < attempts; i++) {
    const result = await ensureContactClean(crmCtx, expected);
    if (result.clean) return { clean: true, detail: null };
    lastDetail = result.detail;
    if (!interactiveCleanup || i === attempts - 1) break;
    console.error(`\n${cleanupInstructions(expected, settings)}`);
    console.error(`Still not clean: ${result.detail ?? "unknown"}`);
    await waitForEnter();
  }

  return { clean: false, detail: lastDetail };
}

export async function runHandoverPreflight(runId: string): Promise<HandoverPreflightReport> {
  const report: HandoverPreflightReport = {
    checks: [],
    ctx: null,
    warmup: null,
    settings: null,
    expectedCrm: null,
    skill: null,
    ownerName: null,
  };
  const pass = (name: string, detail: string) => report.checks.push({ name, ok: true, detail });
  const fail = (name: string, detail: string): never => {
    report.checks.push({ name, ok: false, detail });
    throw new RetrievalPreflightError(`preflight failed [${name}]: ${detail}`, {
      checks: report.checks,
      ctx: report.ctx,
      warmup: report.warmup,
    });
  };

  try {
    await getDb().execute(sql`SELECT 1`);
    pass("database", "DATABASE_URL reachable");
  } catch (err) {
    fail("database", `DATABASE_URL not reachable: ${errMessage(err)}`);
  }

  const stored = await readAgentConfig();
  if (!stored) fail("agent-config", "no agent config stored: save one from Model & Prompt first");
  else pass("agent-config", `stored config ${stored.provider}/${stored.model}`);

  try {
    const stats = await getKbStats();
    const dbIds = new Set(await listKbDocumentIds());
    const fileIds = new Set((await listKbMarkdownFiles()).map(kbDocIdFromPath));
    const missing = diff(fileIds, dbIds);
    const extra = diff(dbIds, fileIds);
    if (stats.documentCount === 0 || stats.chunkCount === 0 || missing.length > 0 || extra.length > 0) {
      pass(
        "knowledge-base",
        `warning: kb tables may be out of sync with knowledge-base/ (docs=${stats.documentCount}, chunks=${stats.chunkCount}` +
          `${missing.length ? `, not ingested: ${missing.join(",")}` : ""}${extra.length ? `, stale in DB: ${extra.join(",")}` : ""}). Run \`npm run kb:ingest\` if retrieval answers look wrong.`,
      );
    } else {
      pass("knowledge-base", `${stats.documentCount} docs / ${stats.chunkCount} chunks match knowledge-base/ files`);
    }
  } catch (err) {
    pass("knowledge-base", `warning: could not verify kb sync: ${errMessage(err)}`);
  }

  const skill = await readHandoverSkillStatus();
  report.skill = skill;
  if (!skill.enabled || !skill.hasTool) {
    fail("handover-skill", "human_handover skill disabled or handover_to_human tool not assigned");
  }
  pass("handover-skill", `human_handover enabled, handover_to_human assigned`);

  const settings = await readHandoverSettings();
  report.settings = settings;
  pass("handover-settings", `tag="${settings.tag || "(disabled)"}", owner="${settings.assignedUserId || "(disabled)"}"`);

  if (!process.env[OPENROUTER_ENV_KEY]?.trim()) {
    fail("openrouter", `${OPENROUTER_ENV_KEY} is not set in .env.local`);
  }
  pass("openrouter", `${OPENROUTER_ENV_KEY} present`);

  const locationId = process.env.HIGHLEVEL_LOCATION_ID?.trim();
  if (!locationId) fail("highlevel-token", "HIGHLEVEL_LOCATION_ID is not set in .env.local");
  const token = await getLocationAccessToken(locationId as string);
  if ("error" in token) fail("highlevel-token", token.error ?? "no token");
  pass("highlevel-token", "location access token resolved");

  let ctx: EvalContext;
  try {
    ctx = await ensureEvalContactAndConversation();
  } catch (err) {
    return fail("eval-contact", errMessage(err));
  }
  report.ctx = ctx;
  pass("eval-contact", `contact ${ctx.contactId}, conversation ${ctx.conversationId}`);

  const crmCtx: CrmContext = { locationId: ctx.locationId, contactId: ctx.contactId };
  const baselineOwnerId = await captureBaselineOwner(crmCtx);
  const expectedCrm = deriveExpectedCrm(settings, baselineOwnerId);
  report.expectedCrm = expectedCrm;

  const ownerName =
    expectedCrm.ownerId !== null ? await lookupOwnerName(ctx.locationId, expectedCrm.ownerId) : null;
  report.ownerName = ownerName;
  pass("crm-assertions", `active assertions: ${formatCrmAssertions(expectedCrm, ownerName)}`);

  const resetBase = { ...ctx, provider: "preflight", runId, history: [] };
  await resetConversationForCase({ ...resetBase, caseId: "warmup-pre" });

  let warmupMessageId: string;
  try {
    ({ messageId: warmupMessageId } = await sendWarmup(ctx));
  } catch (err) {
    return fail("warmup-inbound", errMessage(err));
  }

  const sentAt = Date.now();
  const webhookAt = await waitForWebhook(warmupMessageId, WEBHOOK_TIMEOUT_MS);
  if (!webhookAt) {
    return fail(
      "warmup-webhook",
      "webhook not received: is your production server up and is the ngrok URL registered in the HighLevel app?",
    );
  }
  const webhookMs = Date.now() - sentAt;

  const run = await waitForRun(warmupMessageId);
  const classified = classifyRun(run);
  report.warmup = { messageId: warmupMessageId, webhookMs, runStatus: run?.status ?? "none" };
  if (classified.status !== "completed" || classified.infraError) {
    fail(
      "warmup-turn",
      `warm-up turn did not complete cleanly (status=${classified.status}, error=${classified.errorCode ?? "none"}): ${classified.infraErrorDetail ?? "see server logs"}`,
    );
  }
  pass("warmup", `webhook after ${(webhookMs / 1000).toFixed(1)}s, turn ${classified.status}`);

  await resetConversationForCase({ ...resetBase, caseId: "warmup" });
  return report;
}

export type HandoverProgressEvent = {
  provider: string;
  caseId: string;
  repeat: number;
  done: number;
  total: number;
  turn: HandoverTurn;
};

function progressLine(e: HandoverProgressEvent): string {
  const t = e.turn;
  const ms = t.latency.webhookToSendMs ?? t.latency.turnMs;
  const fired = t.toolCalls.some((c) => c.toolName === HANDOVER_TOOL_NAME);
  const marker = fired ? "FIRED" : "no-handover";
  const label = t.status === "completed" && !t.infraError ? "ok" : `${t.status}${t.infraError ? " (infra)" : ""}`;
  const repeat = e.repeat > 0 ? `#${e.repeat + 1}` : "";
  return `[${e.provider}] ${e.caseId}${repeat} ... ${marker} ${label}${ms !== null ? ` ${(ms / 1000).toFixed(1)}s` : ""}  (${e.done}/${e.total})`;
}

export async function executeHandoverRun(input: {
  cases: HandoverCase[];
  providers: ProviderTarget[];
  repeats: number;
  runId: string;
  interactiveCleanup?: boolean;
  onProgress?: (event: HandoverProgressEvent) => void;
}): Promise<{
  turns: HandoverTurn[];
  expectedCrm: ExpectedCrm;
  settings: HandoverSettings;
  skill: { enabled: boolean; hasTool: boolean; instructionsSha256: string | null };
  ownerName: string | null;
}> {
  const { cases, providers, repeats, runId, onProgress, interactiveCleanup } = input;

  const preflight = await runHandoverPreflight(runId);
  const ctx = preflight.ctx as EvalContext;
  const settings = preflight.settings as HandoverSettings;
  const expectedCrm = preflight.expectedCrm as ExpectedCrm;
  const skill = preflight.skill as NonNullable<HandoverPreflightReport["skill"]>;

  const crmCtx: CrmContext = { locationId: ctx.locationId, contactId: ctx.contactId };
  const clean = await ensureContactCleanForPreflight(crmCtx, expectedCrm, settings, Boolean(interactiveCleanup));
  if (!clean.clean) {
    throw new RetrievalPreflightError(`preflight failed [eval-crm-clean]: ${clean.detail ?? "contact not clean"}`, {
      checks: [
        ...preflight.checks,
        {
          name: "eval-crm-clean",
          ok: false,
          detail: clean.detail ?? "contact not clean before case run",
        },
      ],
      ctx: preflight.ctx,
      warmup: preflight.warmup,
    });
  }

  const turns: HandoverTurn[] = [];
  const total = cases.length * providers.length * repeats;

  for (const target of providers) {
    await withAgentConfig({ provider: target.provider, model: target.model, temperature: EVAL_TEMPERATURE }, async () => {
      for (const evalCase of cases) {
        for (let repeat = 0; repeat < repeats; repeat++) {
          const turn = await runHandoverCase({
            case: evalCase,
            provider: target.provider,
            model: target.model,
            repeat,
            runId,
            ctx,
            expectedCrm,
          });
          turns.push(turn);
          const event: HandoverProgressEvent = {
            provider: target.provider,
            caseId: evalCase.id,
            repeat,
            done: turns.length,
            total,
            turn,
          };
          console.log(progressLine(event));
          onProgress?.(event);
        }
      }
    });
  }

  return {
    turns,
    expectedCrm,
    settings,
    skill,
    ownerName: preflight.ownerName,
  };
}