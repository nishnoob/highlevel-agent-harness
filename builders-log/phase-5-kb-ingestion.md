# Phase 5 — KB ingestion, selective RAG, and viewer

## Shipped

- **Schema** (`drizzle/0007_chief_ronan.sql`): `kb_documents`, `kb_chunks` with `vector(1536)` and HNSW cosine index; custom `pgVector1536` column type in `src/lib/db/vector.ts`.
- **Ingestion** (`src/lib/kb/`): heading-aware chunker with context headers, OpenRouter embeddings, idempotent ingest keyed by file and chunk content hashes (`src/lib/kb/ingest.ts`, `src/lib/db/kb.ts`).
- **CLI**: `npm run kb:ingest` (`--force`, `--dry-run`), `npm run kb:search -- "query"` for threshold calibration (`tsx` devDependency).
- **RAG skill**: `knowledge_base` skill + `search_knowledge_base` tool; `rag.retrieve` Langfuse span; defaults `ragThreshold` 0.45, `topK` 4.
- **Persona**: `DEFAULT_SYSTEM_PROMPT` and human-handover copy updated for Open Road Dealership. Existing `agent_config` rows keep the prior prompt until saved from **Model & Prompt**.
- **Viewer**: `/developers/knowledge-base` (read-only docs/chunks), `GET /api/kb`, `GET /api/kb/[id]`.

## Operational notes

1. After editing Markdown under `knowledge-base/`, run `npm run kb:ingest`.
2. First ingest on this repo: 18 documents, 20 chunks (aggressive section merge on short docs).
3. Re-run ingest: all `unchanged`, zero embedding calls.
4. Calibrate threshold with `npm run kb:search -- "…"`; warranty ~0.55 PASS at 0.45; sunroof top ~0.24 (agent gets `no_relevant_results`).

## Verification left to humans

- Widget abstention table and Langfuse `rag.retrieve` on a live turn (greeting vs policy question).