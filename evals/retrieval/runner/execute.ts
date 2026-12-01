import { sql } from "drizzle-orm";

import { getLocationAccessToken } from "@/lib/crm/auth";
import { getDb } from "@/lib/db/client";
import { getKbStats, listKbDocumentIds } from "@/lib/db/kb";
import { readAgentConfig } from "@/lib/db/config";
import { OPENROUTER_ENV_KEY } from "@/lib/llm/catalog";

import type { CapturedTurn } from "../../core/types";
import type { EvalCase } from "../dataset/schema";

import { classifyRun, waitForRun, waitForWebhook } from "./capture";
import { resetConversationForCase } from "./case-reset";
import { withAgentConfig } from "./config-switch";
import { describeRetrievalConfig, kbDocIdFromPath, listKbMarkdownFiles } from "./describe-run-config";
import { sendWarmup } from "./highlevel-inbound";
import type { ProviderTarget } from "./providers";
import { runCase, WEBHOOK_TIMEOUT_MS } from "./run-case";
import { ensureEvalContactAndConversation, type EvalContext } from "./setup";

export const EVAL_TEMPERATURE = 0;

export type PreflightCheck = { name: string; ok: boolean; detail: string };
export type PreflightReport = {
  checks: PreflightCheck[];
  ctx: EvalContext | null;
  warmup: { messageId: string; webhookMs: number; runStatus: string } | null;
};

export class PreflightError extends Error {
  readonly report: PreflightReport;
  constructor(message: string, report: PreflightReport) {
    super(message);
    this.name = "PreflightError";
    this.report = report;
  }
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function diff(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((x) => !b.has(x)).sort();
}

/**
 * Verifies the whole pipeline before spending tokens. Throws `PreflightError` (readable message, partial report
 * attached) on the first failed check. The warm-up message is a REAL turn on the currently stored agent config.
 */
export async function runPreflight(runId: string): Promise<PreflightReport> {
  const report: PreflightReport = { checks: [], ctx: null, warmup: null };
  const pass = (name: string, detail: string) => report.checks.push({ name, ok: true, detail });
  const fail = (name: string, detail: string): never => {
    report.checks.push({ name, ok: false, detail });
    throw new PreflightError(`preflight failed [${name}]: ${detail}`, report);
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

  const stats = await getKbStats();
  const dbIds = new Set(await listKbDocumentIds());
  const fileIds = new Set((await listKbMarkdownFiles()).map(kbDocIdFromPath));
  const missing = diff(fileIds, dbIds);
  const extra = diff(dbIds, fileIds);
  if (stats.documentCount === 0 || stats.chunkCount === 0 || missing.length > 0 || extra.length > 0) {
    fail(
      "knowledge-base",
      `kb tables out of sync with knowledge-base/ (docs=${stats.documentCount}, chunks=${stats.chunkCount}` +
        `${missing.length ? `, not ingested: ${missing.join(",")}` : ""}${extra.length ? `, stale in DB: ${extra.join(",")}` : ""}). Run \`npm run kb:ingest\`.`,
    );
  }
  pass("knowledge-base", `${stats.documentCount} docs / ${stats.chunkCount} chunks match knowledge-base/ files`);

  const cfg = await describeRetrievalConfig();
  if (!cfg.tool.enabledInSkills) {
    fail("kb-tool", `${cfg.tool.name} is not assigned to any enabled skill, so the agent can never retrieve`);
  }
  pass("kb-tool", `${cfg.tool.name} enabled (topK=${cfg.tool.topK}, threshold=${cfg.tool.ragThreshold})`);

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

  // Make sure the conversation row exists with backfilled_at set BEFORE the first real turn,
  // otherwise ensureBackfilled would pull earlier eval chatter from HighLevel into the DB.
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

export type ProgressEvent = {
  provider: string;
  caseId: string;
  repeat: number;
  done: number;
  total: number;
  turn: CapturedTurn;
};

function progressLine(e: ProgressEvent): string {
  const t = e.turn;
  const ms = t.latency.webhookToSendMs ?? t.latency.turnMs;
  const label = t.status === "completed" && !t.infraError ? "ok" : `${t.status}${t.infraError ? " (infra)" : ""}`;
  const repeat = e.repeat > 0 ? `#${e.repeat + 1}` : "";
  return `[${e.provider}] ${e.caseId}${repeat} ... ${label}${ms !== null ? ` ${(ms / 1000).toFixed(1)}s` : ""}  (${e.done}/${e.total})`;
}

/**
 * Preflight, then per provider switch the stored config (temperature 0) and run every case strictly sequentially
 * (the webhook route aborts in-flight turns for the same contact). The original config is always restored.
 */
export async function executeRun(input: {
  cases: EvalCase[];
  providers: ProviderTarget[];
  repeats: number;
  runId: string;
  onProgress?: (event: ProgressEvent) => void;
}): Promise<CapturedTurn[]> {
  const { cases, providers, repeats, runId, onProgress } = input;

  const preflight = await runPreflight(runId);
  const ctx = preflight.ctx as EvalContext;

  const turns: CapturedTurn[] = [];
  const total = cases.length * providers.length * repeats;

  for (const target of providers) {
    await withAgentConfig({ provider: target.provider, model: target.model, temperature: EVAL_TEMPERATURE }, async () => {
      for (const evalCase of cases) {
        for (let repeat = 0; repeat < repeats; repeat++) {
          const turn = await runCase({
            case: evalCase,
            provider: target.provider,
            model: target.model,
            repeat,
            runId,
            ctx,
          });
          turns.push(turn);
          const event: ProgressEvent = {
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
  return turns;
}
