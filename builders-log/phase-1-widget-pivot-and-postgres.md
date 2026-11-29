# Phase 1 — Widget pivot, Postgres, and Drizzle

The living plan is [highlevel-agent-harness-plan.md](highlevel-agent-harness-plan.md). This entry is what Phase 1 actually shipped, including the decisions that moved off the original scope.

## Goal

Retire the custom `/chat` UI and SSE plumbing. Host the HighLevel embedded chat widget on a fictional car-rental storefront at `/`. Move OAuth tokens, webhook dedupe, and agent config into Postgres, with Drizzle as the schema and query layer. Keep the existing conversation-window cache until Phase 2.

## What was built

- **Storefront + widget** (`src/app/page.tsx`): Open Road Car Rentals landing page. The HighLevel loader (`widgets.leadconnectorhq.com/loader.js`) is embedded when `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID` is set. Links to `/config` and `/traces`.
- **Chat stack removed:** `/chat`, the chat API routes, `chat-hub`, chat schemas, and `src/components/chat/*`. The webhook no longer publishes SSE events.
- **Postgres in Docker** (`docker-compose.yml`): `pgvector/pgvector:pg17` with a healthcheck. `npm run dev` runs `db:up` (`docker compose up -d --wait`), then `db:migrate`, then `next dev`. `db:down` stops the container and keeps the volume.
- **Drizzle** (`src/lib/db/schema.ts`, `drizzle/0000_baseline.sql`): source of truth for `oauth_tokens` (Location and Company, check constraint on kind), `webhook_events` (`dedupe_key` primary key), and `agent_config` (single row, `id = 1`). The baseline migration also runs `CREATE EXTENSION vector` for Phase 3. Repos in `src/lib/db/` (`oauth.ts`, `webhooks.ts`, `config.ts`) use Drizzle; public function signatures stayed the same, so the webhook route and auth code did not change. `npm run db:generate`, `db:migrate`, and `db:studio` (Drizzle Studio).
- **OAuth** (`src/lib/crm/auth.ts`, re-exported from `src/lib/highlevel.ts`): tokens persist in Postgres. Refresh is lazy on expiry, with no single-flight.
- **Webhook dedupe:** `claimWebhookEvent` is an atomic insert (`onConflictDoNothing`). Only inbound customer messages claim a key. The agent's own outbound echoes are dropped first.
- **Config:** `agent_config` is one Postgres row, seeded on first read. Default provider and model are `openai/gpt-4.1-mini`.
- **Prompt and output cap:** `DEFAULT_SYSTEM_PROMPT` in `src/lib/llm/catalog.ts` is the car-rental persona. `streamText` in `src/lib/llm/runner.ts` sets `maxOutputTokens: 1024`.
- **`/traces`:** placeholder page until Phase 2.
- **Dead-code pass:** shadcn `cn` imports point at `@/lib/utils` (they had imported the unrelated `cn` package). Removed `ui/avatar.tsx`, `ui/scroll-area.tsx`, and unused packages (`cn`, the separate `@radix-ui/react-*` packages). Removed unused exports (`OPENROUTER_ENV_KEY`, and exports that nothing imported). Standard shadcn exports such as `CardFooter` were left in place.

### What changed after the first cut

The first cut used hand-written SQL (`migrations/001_init.sql`, `scripts/migrate.ts`, raw `pg`). That was replaced with Drizzle before Phase 1 closed, so a second migration system would not land next to `turn_traces` and the KB tables. `tsx` went with the old runner. The live database was baselined by recording `0000_baseline.sql` as already applied, so existing OAuth and config rows were kept. A scratch database confirmed a fresh migrate creates the three tables and the `vector` extension.

`npm run dev` did not start Postgres at first. It now does. The ngrok tunnel was already running and already matched `HIGHLEVEL_REDIRECT_URI`. A free ngrok URL changes when the tunnel restarts, and then the Marketplace redirect and webhook URL have to be updated.

## Widget spike

A live "hi" through the widget on `/` produced a HighLevel `201` and the reply rendered in the widget. The InboundMessage payload carries `conversationId`, `contactId`, and `chatWidgetId`. The Company token is stored at install. The Location token is exchanged on the first API call, so the Location row appears after the first inbound message.

The contact form on the widget is a HighLevel UI setting (Sites > Chat Widget), not code. It still needs to be on so every conversation has a Contact.

## Decisions

- Default model stays `openai/gpt-4.1-mini`. Haiku 4.5 was the model saved in the old in-memory config, and it is not the cheap starter.
- Output cap is 1024. With no `maxOutputTokens`, OpenRouter reserved Haiku 4.5's 64k maximum and returned 402 while credits could only cover about 8k, even for a short reply.
- Token refresh stays lazy. Single-flight and a 401 retry moved to Phase 5, because HighLevel rotates the refresh token and a lost race can force a reinstall.
- Webhook dedupe has no status column and no startup sweep. A process restart after the 200 drops the turn, because HighLevel does not retry. The sweep is Phase 5.
- `conversation-cache.ts` stays the window source until Phase 2 deletes it.
- `scripts/context-probe.mjs` stays. Knip flags it as unused. It is a manual probe for the cache that Phase 2 replaces. Whether to keep it is a Phase 5 decision.
- Database UI is `npm run db:studio` (Drizzle Studio, `https://local.drizzle.studio`, local API on port 4983). Adminer was the "A" tool from the earlier project, and it was not added.

## Verified

- `npm run dev` brings Postgres up healthy, migrates, then starts Next.js.
- Fresh-database migrate creates `oauth_tokens`, `webhook_events`, `agent_config`, and the `vector` extension.
- Live data survived the Drizzle baseline (Company and Location tokens, config row).
- Duplicate webhook claim is rejected. Config upsert round-trips.
- Widget reply shows in the bubble with a HighLevel `201`.
- Type-check passes. Knip is down to `scripts/context-probe.mjs`.
- Drizzle Studio serves on port 4983. The browser UI was confirmed in use after the change.

## Left in place on purpose

- The old `schema_migrations` table from the hand-written runner is still in the live database. It is unused.
- The real widget dedupe row (`msg:akSnUqU4ZqzolwYxDWcK`) stayed. The test row `msg:dedupe-test-msg-001` was deleted.
- `conversation-cache.ts`, `assembleTurnMessages`, and `normalizeHistoryToModelMessages` stay until Phase 2.

## Next

Phase 2 in the plan: harness refactor, `turn_traces` as its own Drizzle migration, delete the conversation cache once `assembleTurnContext` replaces it, and replace the `/traces` placeholder. Phase 5 holds the startup sweep, token-refresh hardening, webhook retention, the context-probe decision, and a cross-process turn lock.
