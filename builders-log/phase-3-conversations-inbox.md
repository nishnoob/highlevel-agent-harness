# Phase 3 — Conversations inbox (shipped)

Living overview: [highlevel-agent-harness-plan.md](highlevel-agent-harness-plan.md).

## What shipped

- Drizzle migration `0002_conversations_inbox.sql`: `conversations`, `messages`, `agent_runs`; dropped `turn_traces`.
- Ingestion in `src/lib/conversations/ingest.ts`: inbound on webhook (before `after()`), one-time HighLevel backfill keyed on `backfilled_at`, contact snapshot via `GET /contacts/{id}`, agent reply row + `reply_message_id` on send success.
- Context window is a Postgres query in `src/lib/memory/assembler.ts` (last 50 rows up to trigger `(date_added, id)`); window message IDs logged per run.
- Harness writes `agent_runs` only (no trace JSONB); console `[run]` summary line per turn.
- Webhook: resolves `conversationId`, releases dedupe key on ingest failure (500 for retry).
- `/inbox` + `GET /api/conversations` (+ `[id]`). Retired `/traces` and trace APIs.
- Storefront links to `/inbox`. README updated.

## Decisions

- Observability gap until Phase 4 (no prompt/token/latency in DB).
- Staff HighLevel UI replies not ingested.
- Send response without `messageId` → `local-<runId>` row and `reply_id_missing` error code.

## Verification (manual)

- `npm run build` passes.
- Live widget flows: new contact form conversation, multi-turn without repeat `GET /conversations/.../messages` after `backfilled_at` is set.
- Dedupe: replay same webhook → `duplicate: true` at claim or message layer.
- Double-text: superseded run `aborted`, both customer rows in thread.

## Follow-ups

- Phase 4: Langfuse spans and inbox trace links.
- Phase 7: startup sweep for stale `pending` runs (inbox shows "interrupted" after ~5 minutes).