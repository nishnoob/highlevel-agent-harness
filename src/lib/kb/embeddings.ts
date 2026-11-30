import { KB_EMBEDDING_MODEL } from "@/lib/kb/constants";

const OPENROUTER_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings";
const MAX_BATCH = 48;
const MAX_RETRIES = 4;

function requireApiKey(): string {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }
  return key;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type EmbeddingResponse = {
  data?: Array<{ embedding: number[]; index: number }>;
  error?: { message?: string };
};

async function requestEmbeddingsBatch(input: string[]): Promise<number[][]> {
  const apiKey = requireApiKey();
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const res = await fetch(OPENROUTER_EMBEDDINGS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: KB_EMBEDDING_MODEL,
        input,
      }),
    });

    if (res.status === 429 || res.status >= 500) {
      const body = await res.text();
      lastError = new Error(`embeddings HTTP ${res.status}: ${body.slice(0, 200)}`);
      const backoffMs = 500 * 2 ** attempt;
      await sleep(backoffMs);
      continue;
    }

    const json = (await res.json()) as EmbeddingResponse;
    if (!res.ok) {
      const message = json.error?.message ?? `embeddings HTTP ${res.status}`;
      throw new Error(message);
    }

    const rows = json.data ?? [];
    if (rows.length !== input.length) {
      throw new Error(`embeddings returned ${rows.length} rows, expected ${input.length}`);
    }

    const ordered = [...rows].sort((a, b) => a.index - b.index);
    return ordered.map((row) => row.embedding);
  }

  throw lastError ?? new Error("embeddings request failed after retries");
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const all: number[][] = [];
  for (let i = 0; i < texts.length; i += MAX_BATCH) {
    const batch = texts.slice(i, i + MAX_BATCH);
    const embeddings = await requestEmbeddingsBatch(batch);
    all.push(...embeddings);
  }
  return all;
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vec] = await embedTexts([text]);
  if (!vec) {
    throw new Error("embedQuery returned no vector");
  }
  return vec;
}