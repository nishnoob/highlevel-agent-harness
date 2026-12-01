/**
 * Optional Langfuse publisher for retrieval eval runs. Loaded only via dynamic import when --langfuse is set.
 */
import { LangfuseClient } from "@langfuse/client";
import { NotFoundError, ScoreDataType } from "@langfuse/core";
import type { ScoreBody } from "@langfuse/core";
import type { CaseResult, ProviderId, ScoreResult } from "../../core/types";

export const RETRIEVAL_EVAL_DATASET_NAME = "retrieval-eval";

const DATASET_DESCRIPTION =
  "Mirror of evals/retrieval/dataset/cases.jsonl (source of truth for eval cases).";

const MAX_SCORE_COMMENT_CHARS = 500;
const TRACE_LINK_MAX_ATTEMPTS = 5;
const TRACE_LINK_BACKOFF_MS = 1000;

export type PublishSummary = {
  dataset: string;
  runNames: string[];
  itemsUpserted: number;
  runItemsCreated: number;
  scoresPosted: number;
  skipped: { caseId: string; provider: ProviderId; reason: string }[];
  errors: string[];
  url: string;
};

type LegacyDatasetRunItemResponse = {
  id: string;
  datasetRunId: string;
  datasetRunName: string;
  datasetItemId: string;
  traceId: string;
};

export function isLangfuseConfigured(): boolean {
  return Boolean(
    process.env.LANGFUSE_PUBLIC_KEY &&
      process.env.LANGFUSE_SECRET_KEY &&
      process.env.LANGFUSE_BASE_URL,
  );
}

export function publishSelfDescribe(): string {
  return (
    `Langfuse: upsert dataset "${RETRIEVAL_EVAL_DATASET_NAME}" (one item per case, id retrieval-eval:<caseId>); ` +
    `create experiment run items per provider with run name pattern retrieval-eval/<provider>/<runId> ` +
    `linked to production traces; post eval scores on each trace.`
  );
}

function datasetItemIdForCase(caseId: string): string {
  return `${RETRIEVAL_EVAL_DATASET_NAME}:${caseId}`;
}

function truncateComment(text: string): string {
  if (text.length <= MAX_SCORE_COMMENT_CHARS) return text;
  return `${text.slice(0, MAX_SCORE_COMMENT_CHARS - 1)}…`;
}

function langfuseDatasetUrl(datasetId: string): string {
  const base = process.env.LANGFUSE_BASE_URL?.trim().replace(/\/$/, "");
  const projectId = process.env.NEXT_PUBLIC_LANGFUSE_PROJECT_ID?.trim();
  if (!base || !projectId || !datasetId) return "";
  return `${base}/project/${projectId}/datasets/${encodeURIComponent(datasetId)}`;
}

function publicApiBase(): string {
  const base = process.env.LANGFUSE_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  return `${base}/api/public`;
}

function basicAuthHeader(): string {
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY ?? "";
  const secretKey = process.env.LANGFUSE_SECRET_KEY ?? "";
  return `Basic ${Buffer.from(`${publicKey}:${secretKey}`, "utf8").toString("base64")}`;
}

function isNotFoundError(err: unknown): boolean {
  return err instanceof NotFoundError || (err as { statusCode?: number })?.statusCode === 404;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureRetrievalEvalDataset(client: LangfuseClient): Promise<string> {
  try {
    const existing = await client.api.datasets.get(RETRIEVAL_EVAL_DATASET_NAME);
    return existing.id;
  } catch (err) {
    if (!isNotFoundError(err)) throw err;
  }
  const created = await client.api.datasets.create({
    name: RETRIEVAL_EVAL_DATASET_NAME,
    description: DATASET_DESCRIPTION,
    metadata: { source: "evals/retrieval/dataset/cases.jsonl" },
  });
  return created.id;
}

function caseToDatasetPayload(cr: CaseResult) {
  const { case: evalCase } = cr;
  return {
    id: datasetItemIdForCase(evalCase.id),
    datasetName: RETRIEVAL_EVAL_DATASET_NAME,
    input: { input: evalCase.input, history: evalCase.history },
    expectedOutput: {
      retrieval: evalCase.expect.retrieval,
      relevantDocs: evalCase.expect.relevantDocs.map((d) => d.id),
      behavior: evalCase.expect.behavior,
      expectedTool: evalCase.expect.expectedTool ?? null,
      requiredFacts: evalCase.expect.requiredFacts,
    },
    metadata: {
      category: evalCase.category,
      tags: evalCase.tags,
      notes: evalCase.notes,
    },
  };
}

async function upsertDatasetItems(
  client: LangfuseClient,
  cases: CaseResult[],
): Promise<{ itemsUpserted: number; errors: string[] }> {
  const errors: string[] = [];
  const byCaseId = new Map<string, CaseResult>();
  for (const cr of cases) {
    if (!byCaseId.has(cr.case.id)) byCaseId.set(cr.case.id, cr);
  }

  let itemsUpserted = 0;
  for (const cr of byCaseId.values()) {
    try {
      await client.dataset.createItem(caseToDatasetPayload(cr));
      itemsUpserted += 1;
    } catch (err) {
      errors.push(`dataset item ${cr.case.id}: ${formatError(err)}`);
    }
  }
  return { itemsUpserted, errors };
}

async function traceExists(client: LangfuseClient, traceId: string): Promise<boolean> {
  const page = await client.api.observations.getMany({
    traceId,
    limit: 1,
    fields: "core",
  });
  return page.data.length > 0;
}

async function waitForTrace(client: LangfuseClient, traceId: string): Promise<boolean> {
  for (let attempt = 1; attempt <= TRACE_LINK_MAX_ATTEMPTS; attempt++) {
    if (await traceExists(client, traceId)) return true;
    if (attempt < TRACE_LINK_MAX_ATTEMPTS) await sleep(TRACE_LINK_BACKOFF_MS);
  }
  return false;
}

/**
 * v6 @langfuse/client typings omit datasetRunItems; the legacy public endpoint still links existing traces to dataset runs.
 */
async function createDatasetRunItem(params: {
  runName: string;
  datasetItemId: string;
  traceId: string;
  metadata: Record<string, unknown>;
  runDescription?: string;
}): Promise<LegacyDatasetRunItemResponse> {
  const res = await fetch(`${publicApiBase()}/dataset-run-items`, {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      runName: params.runName,
      runDescription: params.runDescription,
      metadata: params.metadata,
      datasetItemId: params.datasetItemId,
      traceId: params.traceId,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`dataset-run-items HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  return (await res.json()) as LegacyDatasetRunItemResponse;
}

function scorePayloadFromResult(
  score: ScoreResult,
  traceId: string,
  datasetRunId?: string,
): ScoreBody | null {
  const comment = truncateComment(score.reason);
  const base = { name: score.name, comment, traceId, ...(datasetRunId ? { datasetRunId } : {}) };

  if (score.value !== null) {
    return {
      ...base,
      value: score.value,
      dataType: ScoreDataType.Numeric,
    };
  }
  if (score.pass !== null) {
    return {
      ...base,
      value: score.pass ? 1 : 0,
      dataType: ScoreDataType.Boolean,
    };
  }
  return null;
}

function postScoresForCase(
  client: LangfuseClient,
  cr: CaseResult,
  traceId: string,
  datasetRunId: string | undefined,
  tally: { scoresPosted: number },
): void {
  for (const score of cr.scores) {
    const body = scorePayloadFromResult(score, traceId, datasetRunId);
    if (body) {
      client.score.create(body);
      tally.scoresPosted += 1;
    }
  }

  client.score.create({
    name: "case.passed",
    value: cr.passed ? 1 : 0,
    dataType: ScoreDataType.Boolean,
    traceId,
    ...(datasetRunId ? { datasetRunId } : {}),
    comment: cr.passed ? "All pass-able scores passed" : "One or more scores failed or turn was infra error",
  });
  tally.scoresPosted += 1;

  if (cr.turn.latency.webhookToSendMs !== null) {
    client.score.create({
      name: "latency.webhook_to_send_ms",
      value: cr.turn.latency.webhookToSendMs,
      dataType: ScoreDataType.Numeric,
      traceId,
      ...(datasetRunId ? { datasetRunId } : {}),
    });
    tally.scoresPosted += 1;
  }
}

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function runNameForProvider(provider: ProviderId, runId: string): string {
  return `${RETRIEVAL_EVAL_DATASET_NAME}/${provider}/${runId}`;
}

function runMetadataForGroup(
  provider: ProviderId,
  model: string,
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  return {
    provider,
    model,
    ...metadata,
  };
}

export async function fetchRootSpanDurationsMs(traceIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!isLangfuseConfigured() || traceIds.length === 0) return out;

  const client = new LangfuseClient();
  const unique = [...new Set(traceIds.filter((id) => id.trim()))];

  await Promise.all(
    unique.map(async (traceId) => {
      try {
        const res = await client.api.observations.getMany({
          traceId,
          isRootObservation: true,
          fields: "metrics,time,basic",
          limit: 10,
        });
        const roots = res.data;
        if (roots.length === 0) return;

        const preferred =
          roots.find((o) => o.name === "webhook.inbound") ??
          roots.find((o) => typeof o.latency === "number") ??
          roots[0];

        if (typeof preferred.latency === "number") {
          out.set(traceId, Math.round(preferred.latency * 1000));
          return;
        }
        if (preferred.startTime && preferred.endTime) {
          const ms =
            new Date(preferred.endTime).getTime() - new Date(preferred.startTime).getTime();
          if (Number.isFinite(ms) && ms >= 0) out.set(traceId, ms);
        }
      } catch {
        // tolerate per-trace failures
      }
    }),
  );

  try {
    await client.flush();
  } catch {
    // ignore flush errors for optional cross-check helper
  }

  return out;
}

export async function publishToLangfuse(params: {
  runId: string;
  runName?: string;
  cases: CaseResult[];
  metadata: Record<string, unknown>;
}): Promise<PublishSummary> {
  const summary: PublishSummary = {
    dataset: RETRIEVAL_EVAL_DATASET_NAME,
    runNames: [],
    itemsUpserted: 0,
    runItemsCreated: 0,
    scoresPosted: 0,
    skipped: [],
    errors: [],
    url: "",
  };

  if (!isLangfuseConfigured()) {
    summary.errors.push("Langfuse credentials missing (LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL)");
    return summary;
  }

  const client = new LangfuseClient();

  try {
    let datasetId: string;
    try {
      datasetId = await ensureRetrievalEvalDataset(client);
      summary.url = langfuseDatasetUrl(datasetId);
    } catch (err) {
      summary.errors.push(`dataset: ${formatError(err)}`);
      await client.flush();
      return summary;
    }

    const upsert = await upsertDatasetItems(client, params.cases);
    summary.itemsUpserted = upsert.itemsUpserted;
    summary.errors.push(...upsert.errors);

    const byProvider = new Map<ProviderId, CaseResult[]>();
    for (const cr of params.cases) {
      const provider = cr.turn.provider;
      const list = byProvider.get(provider) ?? [];
      list.push(cr);
      byProvider.set(provider, list);
    }

    const scoreTally = { scoresPosted: 0 };

    for (const [provider, providerCases] of byProvider) {
      const model = providerCases[0]?.turn.model ?? "unknown";
      const runName = params.runName ?? runNameForProvider(provider, params.runId);
      if (!summary.runNames.includes(runName)) summary.runNames.push(runName);

      const runMetadata = runMetadataForGroup(provider, model, params.metadata);
      let runDatasetId: string | undefined;

      for (const cr of providerCases) {
        const traceId = cr.turn.trace.langfuseTraceId?.trim();
        if (!traceId) {
          summary.skipped.push({
            caseId: cr.case.id,
            provider,
            reason: "missing langfuseTraceId on captured turn",
          });
          continue;
        }

        const ready = await waitForTrace(client, traceId);
        if (!ready) {
          summary.errors.push(
            `trace not found after ${TRACE_LINK_MAX_ATTEMPTS} attempts: case=${cr.case.id} provider=${provider} traceId=${traceId}`,
          );
          continue;
        }

        try {
          const runItem = await createDatasetRunItem({
            runName,
            datasetItemId: datasetItemIdForCase(cr.case.id),
            traceId,
            metadata: runMetadata,
            runDescription: `Retrieval eval run ${params.runId} (${provider}, ${model})`,
          });
          runDatasetId = runItem.datasetRunId;
          summary.runItemsCreated += 1;
        } catch (err) {
          summary.errors.push(
            `run item case=${cr.case.id} provider=${provider}: ${formatError(err)}`,
          );
          continue;
        }

        try {
          postScoresForCase(client, cr, traceId, runDatasetId, scoreTally);
        } catch (err) {
          summary.errors.push(`scores case=${cr.case.id} provider=${provider}: ${formatError(err)}`);
        }
      }
    }

    summary.scoresPosted = scoreTally.scoresPosted;
  } catch (err) {
    summary.errors.push(`publish: ${formatError(err)}`);
  }

  try {
    await client.flush();
  } catch (err) {
    summary.errors.push(`flush: ${formatError(err)}`);
  }

  return summary;
}