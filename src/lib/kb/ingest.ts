import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import {
  deleteKbDocumentsByIds,
  getKbChunkEmbeddingsByHash,
  getKbDocumentById,
  listKbDocumentIds,
  replaceKbDocumentWithChunks,
  type KbChunkInsert,
} from "@/lib/db/kb";
import type { KbCategory } from "@/lib/db/schema";
import {
  CHUNKER_VERSION,
  KB_EMBEDDING_MODEL,
  KB_ROOT_DIR,
} from "@/lib/kb/constants";
import {
  chunkMarkdown,
  parseDocumentTitle,
  parseInventoryId,
  sha256Hex,
} from "@/lib/kb/chunker";
import { embedTexts } from "@/lib/kb/embeddings";

export type IngestKnowledgeBaseOptions = {
  rootDir?: string;
  force?: boolean;
  dryRun?: boolean;
};

export type IngestDocumentResult = {
  id: string;
  action: "added" | "updated" | "unchanged" | "removed";
  chunks: number;
  embeddingCalls: number;
};

export type IngestKnowledgeBaseResult = {
  documents: IngestDocumentResult[];
  totalEmbeddingCalls: number;
};

function isKbCategory(value: string): value is KbCategory {
  return value === "business" || value === "vehicles" || value === "policies" || value === "support";
}

async function walkMarkdownFiles(rootDir: string): Promise<string[]> {
  const out: string[] = [];

  async function walk(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        out.push(full);
      }
    }
  }

  await walk(rootDir);
  return out.sort();
}

function fileContentHash(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

export async function ingestKnowledgeBase(
  options: IngestKnowledgeBaseOptions = {},
): Promise<IngestKnowledgeBaseResult> {
  const rootDir = path.resolve(process.cwd(), options.rootDir ?? KB_ROOT_DIR);
  const force = options.force ?? false;
  const dryRun = options.dryRun ?? false;

  const files = await walkMarkdownFiles(rootDir);
  const fileIds = new Set<string>();
  const results: IngestDocumentResult[] = [];
  let totalEmbeddingCalls = 0;

  for (const absolutePath of files) {
    const relativePath = path.relative(process.cwd(), absolutePath).split(path.sep).join("/");
    const fileName = path.basename(absolutePath, ".md");
    const categoryRaw = path.basename(path.dirname(absolutePath));

    if (!isKbCategory(categoryRaw)) {
      console.warn(`[kb:ingest] skip ${relativePath}: unknown category "${categoryRaw}"`);
      continue;
    }

    const markdown = await readFile(absolutePath, "utf8");
    const contentHash = fileContentHash(markdown);
    const title = parseDocumentTitle(markdown);
    const inventoryId = parseInventoryId(markdown);
    const metadata: Record<string, unknown> = {
      business: "Open Road Dealership",
    };
    if (inventoryId) metadata.inventoryId = inventoryId;

    fileIds.add(fileName);

    const existing = await getKbDocumentById(fileName);
    const unchanged =
      !force &&
      existing &&
      existing.contentHash === contentHash &&
      existing.embeddingModel === KB_EMBEDDING_MODEL &&
      existing.chunkerVersion === CHUNKER_VERSION;

    const actionPreview: IngestDocumentResult["action"] = existing ? "updated" : "added";

    if (unchanged) {
      results.push({ id: fileName, action: "unchanged", chunks: existing.chunkCount, embeddingCalls: 0 });
      continue;
    }

    const drafts = chunkMarkdown(markdown);

    if (dryRun) {
      results.push({ id: fileName, action: actionPreview, chunks: drafts.length, embeddingCalls: 0 });
      continue;
    }

    const priorHashes = existing ? await getKbChunkEmbeddingsByHash(fileName) : new Map<string, number[]>();

    const toEmbedIndexes: number[] = [];
    const embeddingsByIndex = new Map<number, number[]>();

    for (let i = 0; i < drafts.length; i++) {
      const draft = drafts[i]!;
      if (!force && priorHashes.has(draft.contentHash)) {
        embeddingsByIndex.set(i, priorHashes.get(draft.contentHash)!);
      } else {
        toEmbedIndexes.push(i);
      }
    }

    let embeddingCalls = 0;
    if (toEmbedIndexes.length > 0) {
      const texts = toEmbedIndexes.map((i) => drafts[i]!.content);
      const vectors = await embedTexts(texts);
      embeddingCalls = texts.length;
      totalEmbeddingCalls += embeddingCalls;
      for (let j = 0; j < toEmbedIndexes.length; j++) {
        const index = toEmbedIndexes[j]!;
        const vec = vectors[j];
        if (!vec) throw new Error(`missing embedding for chunk index ${index}`);
        embeddingsByIndex.set(index, vec);
      }
    }

    const chunks: KbChunkInsert[] = drafts.map((draft, chunkIndex) => {
      const embedding = embeddingsByIndex.get(chunkIndex);
      if (!embedding) {
        throw new Error(`no embedding for document ${fileName} chunk ${chunkIndex}`);
      }
      return {
        documentId: fileName,
        chunkIndex,
        headingPath: draft.headingPath,
        content: draft.content,
        contentHash: draft.contentHash,
        tokenEstimate: draft.tokenEstimate,
        embedding,
      };
    });

    const action: IngestDocumentResult["action"] = existing ? "updated" : "added";

    await replaceKbDocumentWithChunks(
      {
        id: fileName,
        category: categoryRaw,
        title,
        sourcePath: relativePath,
        contentHash,
        chunkCount: chunks.length,
        embeddingModel: KB_EMBEDDING_MODEL,
        chunkerVersion: CHUNKER_VERSION,
        metadata,
      },
      chunks,
    );

    results.push({ id: fileName, action, chunks: chunks.length, embeddingCalls });
  }

  const staleIds = (await listKbDocumentIds()).filter((id) => !fileIds.has(id));
  for (const id of staleIds) {
    if (!dryRun) {
      await deleteKbDocumentsByIds([id]);
    }
    results.push({ id, action: "removed", chunks: 0, embeddingCalls: 0 });
  }

  return { documents: results, totalEmbeddingCalls };
}

export function printIngestSummary(result: IngestKnowledgeBaseResult): void {
  for (const row of result.documents) {
    console.log(
      `${row.id}: ${row.action} (${row.chunks} chunks${row.embeddingCalls > 0 ? `, ${row.embeddingCalls} embeddings` : ""})`,
    );
  }
  console.log(`Total embedding API calls: ${result.totalEmbeddingCalls}`);
}