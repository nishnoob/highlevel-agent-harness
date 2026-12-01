import { getLocationAccessToken } from "@/lib/crm/auth";

export const HIGHLEVEL_API_BASE = "https://services.leadconnectorhq.com";

const BODY_SNIPPET_CHARS = 400;

/** Typed error for every failed HighLevel/runner HTTP step. Never an opaque `Error`. */
export class HighLevelHttpError extends Error {
  readonly step: string;
  /** HTTP status; 0 when the request never got a response (network error, no token). */
  readonly status: number;
  readonly bodySnippet: string;
  /** Extra actionable text (e.g. missing scope). */
  readonly hint: string | null;

  constructor(input: { step: string; status: number; bodySnippet: string; hint?: string | null }) {
    const hint = input.hint ?? null;
    super(
      `${input.step} failed (HTTP ${input.status}): ${input.bodySnippet}${hint ? ` - ${hint}` : ""}`,
    );
    this.name = "HighLevelHttpError";
    this.step = input.step;
    this.status = input.status;
    this.bodySnippet = input.bodySnippet;
    this.hint = hint;
  }
}

export function snippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= BODY_SNIPPET_CHARS ? flat : `${flat.slice(0, BODY_SNIPPET_CHARS)}...`;
}

export async function resolveToken(locationId: string, step: string): Promise<string> {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) {
    throw new HighLevelHttpError({ step, status: 0, bodySnippet: snippet(t.error ?? "no access token") });
  }
  return t.token;
}

export type HighLevelJson = Record<string, unknown>;

/** One authenticated JSON request. Throws `HighLevelHttpError` on network failure or non-2xx. */
export async function highLevelJson(input: {
  step: string;
  method: "GET" | "POST";
  path: string;
  version: string;
  token: string;
  body?: unknown;
  hint?: (status: number, bodyText: string) => string | null;
}): Promise<{ status: number; json: HighLevelJson }> {
  let res: Response;
  try {
    res = await fetch(`${HIGHLEVEL_API_BASE}${input.path}`, {
      method: input.method,
      headers: {
        Authorization: `Bearer ${input.token}`,
        Version: input.version,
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
      hint: input.hint?.(res.status, text) ?? null,
    });
  }

  let json: HighLevelJson = {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === "object" && parsed !== null) json = parsed as HighLevelJson;
  } catch {
    // Non-JSON 2xx body: leave empty, callers validate the fields they need.
  }
  return { status: res.status, json };
}
