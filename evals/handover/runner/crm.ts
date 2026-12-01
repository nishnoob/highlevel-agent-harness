import type { CrmState, ExpectedCrm } from "../types";
import {
  HighLevelHttpError,
  highLevelJson,
  resolveToken,
  snippet,
  type HighLevelJson,
} from "../../retrieval/runner/http";

export type CrmContext = { locationId: string; contactId: string };

const CONTACTS_API_VERSION = "2021-07-28";
const CLEAN_POLL_MS = 1_000;
const CLEAN_DEFAULT_TIMEOUT_MS = 15_000;
const SETTLED_DELAY_MS = 1_500;
const SETTLED_POLL_MS = 500;
const SETTLED_DEFAULT_TIMEOUT_MS = 8_000;

/**
 * How to clear contact owner on PUT /contacts/{id}.
 * Spike 2026-12-01 (`npm run eval:handover:crm-spike`): only `{ assignedTo: null }` clears owner on read-back;
 * `assignedTo: ""` and omitting the field do not. Tag DELETE `{ tags: [...] }` works (~340ms read lag).
 */
export type OwnerClearStrategy = "null" | "empty_string" | "omit";
export const OWNER_CLEAR_STRATEGY: OwnerClearStrategy = "null";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeAssignedTo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseCrmState(json: HighLevelJson): CrmState {
  const raw =
    typeof json.contact === "object" && json.contact !== null
      ? (json.contact as Record<string, unknown>)
      : (json as Record<string, unknown>);
  const tagField = raw.tags;
  const tags = Array.isArray(tagField) ? tagField.filter((t): t is string => typeof t === "string") : [];
  return { tags, assignedTo: normalizeAssignedTo(raw.assignedTo) };
}

function ownersMatch(a: string | null, b: string | null): boolean {
  return a === b;
}

async function highLevelMutate(input: {
  step: string;
  method: "PUT" | "DELETE";
  path: string;
  token: string;
  body?: unknown;
}): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`https://services.leadconnectorhq.com${input.path}`, {
      method: input.method,
      headers: {
        Authorization: `Bearer ${input.token}`,
        Version: CONTACTS_API_VERSION,
        Accept: "application/json",
        ...(input.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(input.body !== undefined ? { body: JSON.stringify(input.body) } : {}),
    });
  } catch (err) {
    throw new HighLevelHttpError({
      step: input.step,
      status: 0,
      bodySnippet: snippet(err instanceof Error ? err.message : String(err)),
    });
  }
  const text = await res.text();
  if (!res.ok) {
    throw new HighLevelHttpError({
      step: input.step,
      status: res.status,
      bodySnippet: snippet(text),
    });
  }
}

async function deleteContactTags(ctx: CrmContext, tags: string[]): Promise<void> {
  if (tags.length === 0) return;
  const step = "contacts.delete_tags";
  const token = await resolveToken(ctx.locationId, step);
  await highLevelMutate({
    step,
    method: "DELETE",
    path: `/contacts/${ctx.contactId}/tags`,
    token,
    body: { tags },
  });
}

function ownerPutBody(
  ownerId: string | null,
  mode: "set" | "clear",
): Record<string, unknown> | null {
  if (mode === "set" && ownerId) {
    return { assignedTo: ownerId };
  }
  if (mode === "clear") {
    if (OWNER_CLEAR_STRATEGY === "null") return { assignedTo: null };
    if (OWNER_CLEAR_STRATEGY === "empty_string") return { assignedTo: "" };
    return null;
  }
  if (ownerId) return { assignedTo: ownerId };
  if (OWNER_CLEAR_STRATEGY === "null") return { assignedTo: null };
  if (OWNER_CLEAR_STRATEGY === "empty_string") return { assignedTo: "" };
  return null;
}

async function putContactOwner(ctx: CrmContext, ownerId: string | null): Promise<void> {
  const step = "contacts.update_owner";
  const token = await resolveToken(ctx.locationId, step);
  const body = ownerPutBody(ownerId, ownerId ? "set" : "clear");
  if (body === null && OWNER_CLEAR_STRATEGY === "omit") {
    return;
  }
  await highLevelMutate({
    step,
    method: "PUT",
    path: `/contacts/${ctx.contactId}`,
    token,
    body: body ?? {},
  });
}

function isClean(state: CrmState, expected: ExpectedCrm): boolean {
  const tagOk = !expected.tag || !state.tags.includes(expected.tag);
  const ownerOk = ownersMatch(state.assignedTo, expected.baselineOwnerId);
  return tagOk && ownerOk;
}

export async function readCrmState(ctx: CrmContext): Promise<CrmState> {
  const step = "contacts.get";
  const token = await resolveToken(ctx.locationId, step);
  const { json } = await highLevelJson({
    step,
    method: "GET",
    path: `/contacts/${ctx.contactId}`,
    version: CONTACTS_API_VERSION,
    token,
  });
  return parseCrmState(json);
}

export async function captureBaselineOwner(ctx: CrmContext): Promise<string | null> {
  const state = await readCrmState(ctx);
  return state.assignedTo;
}

export async function ensureContactClean(
  ctx: CrmContext,
  expected: ExpectedCrm,
  opts?: { timeoutMs?: number },
): Promise<{ clean: boolean; state: CrmState | null; detail: string | null }> {
  const timeoutMs = opts?.timeoutMs ?? CLEAN_DEFAULT_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  let lastError: string | null = null;

  try {
    if (expected.tag) {
      try {
        const before = await readCrmState(ctx);
        if (before.tags.includes(expected.tag)) {
          await deleteContactTags(ctx, [expected.tag]);
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    try {
      const before = await readCrmState(ctx);
      if (!ownersMatch(before.assignedTo, expected.baselineOwnerId)) {
        await putContactOwner(ctx, expected.baselineOwnerId);
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    while (Date.now() < deadline) {
      try {
        const state = await readCrmState(ctx);
        if (isClean(state, expected)) {
          return { clean: true, state, detail: null };
        }
        lastError = `still dirty: tags=${JSON.stringify(state.tags)} assignedTo=${state.assignedTo ?? "null"}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
      await sleep(CLEAN_POLL_MS);
    }

    try {
      const state = await readCrmState(ctx);
      return {
        clean: false,
        state,
        detail: lastError ?? "timeout waiting for clean contact",
      };
    } catch {
      return { clean: false, state: null, detail: lastError ?? "timeout and final read failed" };
    }
  } catch (err) {
    return {
      clean: false,
      state: null,
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

function expectsVisible(state: CrmState, expected: ExpectedCrm): boolean {
  const tagOk = !expected.tag || state.tags.includes(expected.tag);
  const ownerOk = !expected.ownerId || ownersMatch(state.assignedTo, expected.ownerId);
  return tagOk && ownerOk;
}

export async function readCrmStateSettled(
  ctx: CrmContext,
  expected: ExpectedCrm,
  shouldHaveFired: boolean,
  opts?: { timeoutMs?: number },
): Promise<CrmState> {
  if (!shouldHaveFired) {
    await sleep(SETTLED_DELAY_MS);
    return readCrmState(ctx);
  }

  const timeoutMs = opts?.timeoutMs ?? SETTLED_DEFAULT_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  let lastState: CrmState | null = null;
  let lastError: Error | null = null;

  while (Date.now() < deadline) {
    try {
      const state = await readCrmState(ctx);
      lastState = state;
      if (expectsVisible(state, expected)) return state;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
    await sleep(SETTLED_POLL_MS);
  }

  if (lastState) return lastState;
  throw lastError ?? new HighLevelHttpError({ step: "contacts.get", status: 0, bodySnippet: "no successful read" });
}

/** Used by crm-spike.ts to exercise owner-clear variants without importing spike-only logic elsewhere. */
export async function putContactOwnerForEval(
  ctx: CrmContext,
  patch: Record<string, unknown>,
): Promise<void> {
  const step = "contacts.update_patch";
  const token = await resolveToken(ctx.locationId, step);
  await highLevelMutate({
    step,
    method: "PUT",
    path: `/contacts/${ctx.contactId}`,
    token,
    body: patch,
  });
}

/** Used by crm-spike.ts for tag add/remove probes. */
export async function addContactTagsForEval(ctx: CrmContext, tags: string[]): Promise<void> {
  if (tags.length === 0) return;
  const step = "contacts.add_tags";
  const token = await resolveToken(ctx.locationId, step);
  await highLevelJson({
    step,
    method: "POST",
    path: `/contacts/${ctx.contactId}/tags`,
    version: CONTACTS_API_VERSION,
    token,
    body: { tags },
  });
}