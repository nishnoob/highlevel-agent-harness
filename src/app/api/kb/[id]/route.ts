import { getKbChunksForDocument, getKbDocumentById } from "@/lib/db/kb";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const document = await getKbDocumentById(id);
  if (!document) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  const chunks = await getKbChunksForDocument(id);
  return Response.json({
    document: {
      id: document.id,
      category: document.category,
      title: document.title,
      sourcePath: document.sourcePath,
      chunkCount: document.chunkCount,
      embeddingModel: document.embeddingModel,
      chunkerVersion: document.chunkerVersion,
      metadata: document.metadata ?? {},
      ingestedAt: document.ingestedAt.toISOString(),
    },
    chunks,
  });
}