import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { getKbStats, listKbDocuments } from "@/lib/db/kb";
import { getAllToolSettings, listSkillsFromDb } from "@/lib/db/skills";
import { CHUNKER_VERSION, KB_EMBEDDING_MODEL, KB_ROOT_DIR } from "@/lib/kb/constants";
import { ensureToolsRegistered, getSettingsKeyForTool, getTool } from "@/lib/skills";
import type { TurnContext } from "@/lib/skills/types";

import { KB_TOOL_NAME, VECTOR_INDEX_NAME } from "./capture";

export type RetrievalRunConfig = {
  tool: {
    name: string;
    /** True if an enabled skill assigns the tool (otherwise production never offers it to the model). */
    enabledInSkills: boolean;
    topK: number;
    ragThreshold: number;
    /** True if a tool_settings row exists for the tool; false means code defaults apply. */
    settingsFromDb: boolean;
  };
  embeddingModel: string;
  /** Chunker version in code vs. the versions recorded on the ingested documents. */
  chunkerVersion: string;
  ingestedChunkerVersions: string[];
  ingestedEmbeddingModels: string[];
  similarity: "cosine";
  vectorIndex: string;
  kb: { documentCount: number; chunkCount: number; lastIngestedAt: string | null; filesSha256: string };
  skillsInstructionsSha256: string;
  enabledSkillIds: string[];
};

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Markdown files under `knowledge-base/` as sorted repo-relative paths (same walk root as `kb:ingest`). */
export async function listKbMarkdownFiles(): Promise<string[]> {
  const root = path.resolve(process.cwd(), KB_ROOT_DIR);
  const entries = await readdir(root, { recursive: true });
  return entries
    .filter((e) => e.endsWith(".md"))
    .map((e) => path.join(KB_ROOT_DIR, e).split(path.sep).join("/"))
    .sort();
}

/** KB document ids as `kb:ingest` derives them: the file basename without `.md`. */
export function kbDocIdFromPath(file: string): string {
  return path.basename(file, ".md");
}

async function hashKbFiles(files: string[]): Promise<string> {
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(`${file}\0`).update(await readFile(path.resolve(process.cwd(), file), "utf8")).update("\0");
  }
  return hash.digest("hex");
}

const probeTurn: TurnContext = {
  locationId: "eval",
  contactId: "eval",
  conversationId: "eval",
  runId: "eval",
  now: new Date(),
};

type KbToolContext = { topK: number; ragThreshold: number };

/** Resolves tool settings like `resolveForTurn`: stored settings over defaults, falling back to defaults when invalid. */
async function resolveKbToolContext(stored: Record<string, unknown> | undefined): Promise<KbToolContext> {
  ensureToolsRegistered();
  const def = getTool(KB_TOOL_NAME);
  if (!def?.buildContext) throw new Error(`${KB_TOOL_NAME} is not registered`);
  let built: Record<string, unknown>;
  try {
    built = await def.buildContext(stored ?? {}, probeTurn, KB_TOOL_NAME);
  } catch {
    built = await def.buildContext({}, probeTurn, KB_TOOL_NAME);
  }
  return { topK: Number(built.topK), ragThreshold: Number(built.ragThreshold) };
}

export async function describeRetrievalConfig(): Promise<RetrievalRunConfig> {
  const [skills, toolSettings, stats, docs, files] = await Promise.all([
    listSkillsFromDb(),
    getAllToolSettings(),
    getKbStats(),
    listKbDocuments(),
    listKbMarkdownFiles(),
  ]);

  ensureToolsRegistered();
  const settingsKey = getSettingsKeyForTool(KB_TOOL_NAME);
  const stored = settingsKey ? toolSettings[settingsKey] : undefined;
  const context = await resolveKbToolContext(stored);

  const enabled = skills.filter((s) => s.enabled).sort((a, b) => a.id.localeCompare(b.id));
  const unique = (values: string[]) => [...new Set(values)].sort();

  return {
    tool: {
      name: KB_TOOL_NAME,
      enabledInSkills: enabled.some((s) => s.tools.includes(KB_TOOL_NAME)),
      topK: context.topK,
      ragThreshold: context.ragThreshold,
      settingsFromDb: stored !== undefined,
    },
    embeddingModel: KB_EMBEDDING_MODEL,
    chunkerVersion: CHUNKER_VERSION,
    ingestedChunkerVersions: unique(docs.map((d) => d.chunkerVersion)),
    ingestedEmbeddingModels: unique(docs.map((d) => d.embeddingModel)),
    similarity: "cosine",
    vectorIndex: VECTOR_INDEX_NAME,
    kb: {
      documentCount: stats.documentCount,
      chunkCount: stats.chunkCount,
      // getKbStats() selects max(...) via raw sql, which the driver may hand back as a string rather than a Date.
      lastIngestedAt: stats.lastIngestedAt ? new Date(stats.lastIngestedAt).toISOString() : null,
      filesSha256: await hashKbFiles(files),
    },
    skillsInstructionsSha256: sha256(
      JSON.stringify(enabled.map((s) => ({ id: s.id, instructions: s.instructions, tools: s.tools }))),
    ),
    enabledSkillIds: enabled.map((s) => s.id),
  };
}
