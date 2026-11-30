import { eq, inArray, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { kbChunks, kbDocuments, type KbCategory } from "@/lib/db/schema";
import { vectorToSql } from "@/lib/db/vector";

export type KbDocumentRow = typeof kbDocuments.$inferSelect;
export type KbChunkRow = typeof kbChunks.$inferSelect;

export type KbDocumentSummary = {
  id: string;
  category: KbCategory;
  title: string;
  sourcePath: string;
  chunkCount: number;
  embeddingModel: string;
  chunkerVersion: string;
  metadata: Record<string, unknown>;
  ingestedAt: Date;
};

export type KbChunkPublic = {
  id: string;
  chunkIndex: number;
  headingPath: string;
  content: string;
  tokenEstimate: number;
};

export type KbStats = {
  documentCount: number;
  chunkCount: number;
  embeddingModel: string | null;
  lastIngestedAt: Date | null;
};

export async function getKbStats(): Promise<KbStats> {
  const db = getDb();
  const [docs] = await db
    .select({
      documentCount: sql<number>`count(*)::int`,
      lastIngestedAt: sql<Date | null>`max(${kbDocuments.ingestedAt})`,
      embeddingModel: sql<string | null>`max(${kbDocuments.embeddingModel})`,
    })
    .from(kbDocuments);

  const [chunks] = await db.select({ chunkCount: sql<number>`count(*)::int` }).from(kbChunks);

  return {
    documentCount: docs?.documentCount ?? 0,
    chunkCount: chunks?.chunkCount ?? 0,
    embeddingModel: docs?.embeddingModel ?? null,
    lastIngestedAt: docs?.lastIngestedAt ?? null,
  };
}

export async function listKbDocuments(): Promise<KbDocumentSummary[]> {
  const rows = await getDb().select().from(kbDocuments).orderBy(kbDocuments.category, kbDocuments.id);
  return rows.map((row) => ({
    id: row.id,
    category: row.category as KbCategory,
    title: row.title,
    sourcePath: row.sourcePath,
    chunkCount: row.chunkCount,
    embeddingModel: row.embeddingModel,
    chunkerVersion: row.chunkerVersion,
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
    ingestedAt: row.ingestedAt,
  }));
}

export async function getKbDocumentById(id: string): Promise<KbDocumentRow | null> {
  const [row] = await getDb().select().from(kbDocuments).where(eq(kbDocuments.id, id)).limit(1);
  return row ?? null;
}

export async function listKbDocumentIds(): Promise<string[]> {
  const rows = await getDb().select({ id: kbDocuments.id }).from(kbDocuments);
  return rows.map((r) => r.id);
}

export async function getKbChunksForDocument(documentId: string): Promise<KbChunkPublic[]> {
  const rows = await getDb()
    .select({
      id: kbChunks.id,
      chunkIndex: kbChunks.chunkIndex,
      headingPath: kbChunks.headingPath,
      content: kbChunks.content,
      tokenEstimate: kbChunks.tokenEstimate,
    })
    .from(kbChunks)
    .where(eq(kbChunks.documentId, documentId))
    .orderBy(kbChunks.chunkIndex);
  return rows;
}

export async function getKbChunkEmbeddingsByHash(
  documentId: string,
): Promise<Map<string, number[]>> {
  const rows = await getDb()
    .select({
      contentHash: kbChunks.contentHash,
      embedding: kbChunks.embedding,
    })
    .from(kbChunks)
    .where(eq(kbChunks.documentId, documentId));

  const map = new Map<string, number[]>();
  for (const row of rows) {
    map.set(row.contentHash, row.embedding);
  }
  return map;
}

export type KbDocumentUpsert = {
  id: string;
  category: KbCategory;
  title: string;
  sourcePath: string;
  contentHash: string;
  chunkCount: number;
  embeddingModel: string;
  chunkerVersion: string;
  metadata: Record<string, unknown>;
};

export type KbChunkInsert = {
  documentId: string;
  chunkIndex: number;
  headingPath: string;
  content: string;
  contentHash: string;
  tokenEstimate: number;
  embedding: number[];
};

export async function replaceKbDocumentWithChunks(
  document: KbDocumentUpsert,
  chunks: KbChunkInsert[],
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(kbDocuments)
      .values({
        id: document.id,
        category: document.category,
        title: document.title,
        sourcePath: document.sourcePath,
        contentHash: document.contentHash,
        chunkCount: document.chunkCount,
        embeddingModel: document.embeddingModel,
        chunkerVersion: document.chunkerVersion,
        metadata: document.metadata,
        ingestedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: kbDocuments.id,
        set: {
          category: document.category,
          title: document.title,
          sourcePath: document.sourcePath,
          contentHash: document.contentHash,
          chunkCount: document.chunkCount,
          embeddingModel: document.embeddingModel,
          chunkerVersion: document.chunkerVersion,
          metadata: document.metadata,
          ingestedAt: new Date(),
        },
      });

    await tx.delete(kbChunks).where(eq(kbChunks.documentId, document.id));

    if (chunks.length === 0) return;

    await tx.insert(kbChunks).values(
      chunks.map((chunk) => ({
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        headingPath: chunk.headingPath,
        content: chunk.content,
        contentHash: chunk.contentHash,
        tokenEstimate: chunk.tokenEstimate,
        embedding: chunk.embedding,
      })),
    );
  });
}

export async function deleteKbDocumentsByIds(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const result = await getDb().delete(kbDocuments).where(inArray(kbDocuments.id, ids));
  return result.rowCount ?? ids.length;
}

export type KbSearchHit = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  headingPath: string;
  content: string;
  similarity: number;
};

export async function searchKbChunksByVector(params: {
  queryEmbedding: number[];
  topK: number;
}): Promise<KbSearchHit[]> {
  const literal = vectorToSql(params.queryEmbedding);
  const db = getDb();

  const rows = await db.execute(sql`
    SELECT
      c.id AS chunk_id,
      c.document_id,
      d.title AS document_title,
      c.heading_path,
      c.content,
      1 - (c.embedding <=> ${literal}::vector) AS similarity
    FROM kb_chunks c
    INNER JOIN kb_documents d ON d.id = c.document_id
    ORDER BY c.embedding <=> ${literal}::vector
    LIMIT ${params.topK}
  `);

  const resultRows = rows.rows as Array<{
    chunk_id: string;
    document_id: string;
    document_title: string;
    heading_path: string;
    content: string;
    similarity: number;
  }>;

  return resultRows.map((row) => ({
    chunkId: row.chunk_id,
    documentId: row.document_id,
    documentTitle: row.document_title,
    headingPath: row.heading_path,
    content: row.content,
    similarity: Number(row.similarity),
  }));
}