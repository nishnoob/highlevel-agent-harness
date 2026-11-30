import { withSpan } from "@/lib/observability/with-span";
import { searchKbChunksByVector, type KbSearchHit } from "@/lib/db/kb";
import { DEFAULT_RAG_THRESHOLD, DEFAULT_RAG_TOP_K } from "@/lib/kb/constants";
import { embedQuery } from "@/lib/kb/embeddings";

export type KnowledgeBaseSearchResult =
  | {
      status: "ok";
      query: string;
      threshold: number;
      results: Array<{
        source: string;
        title: string;
        section: string;
        content: string;
        score: number;
      }>;
    }
  | {
      status: "no_relevant_results";
      query: string;
      threshold: number;
      candidates: Array<{
        source: string;
        title: string;
        section: string;
        score: number;
      }>;
    };

const CONTENT_MAX_CHARS = 1_200;

function trimContent(text: string): string {
  if (text.length <= CONTENT_MAX_CHARS) return text;
  return `${text.slice(0, CONTENT_MAX_CHARS)}…`;
}

function hitToCandidate(hit: KbSearchHit) {
  return {
    source: hit.documentId,
    title: hit.documentTitle,
    section: hit.headingPath,
    score: Math.round(hit.similarity * 1000) / 1000,
  };
}

function ragResultToObservationOutput(result: KnowledgeBaseSearchResult) {
  if (result.status === "ok") {
    const scores = result.results.map((r) => r.score);
    return {
      status: result.status,
      documents: result.results,
      scores,
    };
  }
  const scores = result.candidates.map((c) => c.score);
  return {
    status: result.status,
    threshold: result.threshold,
    candidates: result.candidates,
    scores,
  };
}

export async function searchKnowledgeBase(params: {
  query: string;
  topK?: number;
  ragThreshold?: number;
}): Promise<KnowledgeBaseSearchResult> {
  const topK = params.topK ?? DEFAULT_RAG_TOP_K;
  const threshold = params.ragThreshold ?? DEFAULT_RAG_THRESHOLD;
  const query = params.query.trim();

  return withSpan(
    "rag.retrieve",
    { similarity: "cosine" },
    async () => {
      const queryEmbedding = await embedQuery(query);
      const hits = await searchKbChunksByVector({ queryEmbedding, topK: Math.max(topK, 8) });

      const candidates = hits.map(hitToCandidate);
      const above = hits.filter((hit) => hit.similarity >= threshold);

      if (above.length === 0) {
        return {
          status: "no_relevant_results" as const,
          query,
          threshold,
          candidates,
        };
      }

      return {
        status: "ok" as const,
        query,
        threshold,
        results: above.slice(0, topK).map((hit) => ({
          ...hitToCandidate(hit),
          content: trimContent(hit.content),
        })),
      };
    },
    (result) => {
      const scores = (result.status === "ok" ? result.results : result.candidates)
        .slice(0, 5)
        .map((c) => c.score);
      return {
        output: ragResultToObservationOutput(result),
        metadata: {
          rag_status: result.status,
          result_count: result.status === "ok" ? result.results.length : 0,
          candidate_count:
            result.status === "ok" ? result.results.length : result.candidates.length,
          top_scores: scores,
        },
      };
    },
    {
      asType: "retriever",
      input: { query, topK, ragThreshold: threshold },
    },
  );
}