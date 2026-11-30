---
name: HighLevel Agent Harness Plan
overview: Pivot from the custom /chat UI to the HighLevel embedded chat widget and build a multi-provider Conversation AI Agent Harness where the agent is the only sender, conversations and messages are stored locally (HighLevel fetched once per conversation), with a conversations inbox, Langfuse observability, selective RAG, and extensible CRM/Calendar skills, in 6 phases plus a final improvements phase.
todos:
  - id: phase-1-widget-and-db
    content: "Phase 1: Remove custom /chat UI & SSE plumbing, set up local Postgres + pgvector with Drizzle (oauth_tokens, webhook_events, agent_config), migrate OAuth (with lazy refresh) and config persistence, and build fictional business storefront on / with embedded HighLevel chat widget"
    status: completed
  - id: phase-2-harness-and-traces
    content: "Phase 2: Refactor OpenRouter LLM abstraction with tool loop & token usage, build assembleTurnContext (window from latest turn trace, HighLevel fetch only when no trace exists), no-wait abort-and-supersede with pending turn_traces row before LLM, standalone runAgentTurn harness + TraceBuilder, finalize turn_traces in finally, and build /traces Inspector UI with dedicated skeleton loader"
    status: completed
  - id: phase-3-conversations-inbox
    content: "Phase 3: Conversations inbox: own conversations, messages, and agent_runs tables (HighLevel IDs as idempotency keys), inbound, reply, and backfill ingestion, query-based context window, drop turn_traces, and an inbox page that replaces /traces"
    status: pending
  - id: phase-4-observability-langfuse
    content: "Phase 4: Local Langfuse observability: self-hosted Langfuse via docker compose, one OpenTelemetry trace per agent run with child spans for context, LLM generation, and HighLevel calls, conversation sessions, and inbox links to each run's Langfuse trace"
    status: pending
  - id: phase-5-kb-selective-rag
    content: "Phase 5: Ingest 18 dealership KB Markdown docs from knowledge-base/, build chunker + OpenRouter embeddings + idempotent pgvector ingestion script (npm run kb:ingest), and wire selective search_knowledge_base tool with grounding & abstention rules"
    status: completed
  - id: phase-6-skills-and-crm
    content: "Phase 6: Expand HighLevel CRM & Calendars client with CRM call spans in Langfuse, build extensible SkillRegistry, implement update_contact_field and appointment_booking (relative dates, no-availability, slot-taken races), and update /config"
    status: pending
  - id: phase-7-improvements
    content: "Phase 7: Improvements deferred from Phase 1: startup sweep for interrupted turns, token refresh hardening (single-flight and 401 retry), webhook_events retention, context-probe decision, and cross-process turn lock if we ever run more than one instance"
    status: pending
isProject: false
---

# HighLevel Conversation AI Agent Harness — Phased Plan

## Architecture Overview

We are retiring the custom `/chat` UI and SSE plumbing in favor of the real **HighLevel embedded chat widget** hosted on a fictional business storefront page (`/`). The Next.js 15 app serves three roles: fictional business storefront with embedded widget (`/`), webhook + agent harness runtime (`/api/webhooks/highlevel`), and the harness control plane and trace inspector (`/config`, `/traces`). Postgres + `pgvector` holds OAuth tokens, webhook dedupe, conversations, messages, agent runs (Phase 3), and KB vectors (Phase 5). Observability data (spans, prompts, token usage) lives in a local Langfuse instance (Phase 4), not in our database.

> **Direction change:** Phase 2 stored the conversation window in `turn_traces`. Phase 3 replaces that with our own `conversations`, `messages`, and `agent_runs` tables, and Phase 4 moves observability to Langfuse. The diagram and the Trace-Backed Memory Design section below describe the Phase 2 state and are superseded by Phases 3 and 4.

```mermaid
flowchart TD
  Widget["Embedded HighLevel Chat Widget on /"] --> GHL["HighLevel (transcript, first turn only)"]
  GHL -->|"InboundMessage webhook"| Webhook["POST /api/webhooks/highlevel"]
  Webhook --> Dedupe["Postgres webhook_events dedupe"]
  Dedupe -->|"200 OK + after()"| Harness["runAgentTurn() Harness Core"]
  Harness --> Context["assembleTurnContext: latest turn_trace window, else GET messages once"]
  TraceDB -->|"latest window per conversation"| Context
  Context --> LLMLoop["Multi-Provider LLM Loop (OpenAI / Anthropic / Gemini)"]
  LLMLoop -->|"Selective tool call"| RAG["search_knowledge_base (pgvector)"]
  LLMLoop -->|"Skill tool calls"| Skills["SkillRegistry (CRM / Calendar)"]
  Skills --> CRMClient["HighLevel CRM Client"]
  LLMLoop -->|"Final reply"| SendReply["POST /conversations/messages"]
  SendReply --> GHL
  Harness -->|"finally: write trace"| TraceDB["Postgres turn_traces"]
  TraceDB --> TraceUI["/traces Inspector UI"]
  ConfigUI["/config Dashboard"] --> ConfigStore["Agent config"]
```

### Target Module Boundaries

- `src/lib/db/`: Drizzle schema (`schema.ts`), the Postgres pool and client (`client.ts`), and typed repositories (`oauth`, `webhooks`, `config`, `conversations`, `messages`, `agent_runs` from Phase 3, and later `kb`). Migrations are generated into `drizzle/` by drizzle-kit.
- `src/lib/memory/`: `assembleTurnContext()` and the window logic. Phase 2 reads `turn_traces` first, with HighLevel only when no trace exists. Phase 3 reads `messages` only, so it writes nothing and never depends on traces.
- `src/lib/conversations/` (Phase 3): ingestion for inbound customer messages, agent replies, and HighLevel backfill. Idempotent on HighLevel message IDs.
- `src/lib/observability/` (Phase 4): Langfuse client, span helpers, and the flush and error-isolation wrapper around each agent run.
- `src/lib/crm/`: Modular HighLevel API client split into `auth.ts` (OAuth + token refresh), `conversations.ts`, `contacts.ts` (fields, custom fields), and `calendars.ts` (free slots, appointment creation).
- `src/lib/llm/`: Provider-agnostic `LLMProvider` interface, `ProviderRegistry`, OpenRouter multi-family adapter (`openai/*`, `anthropic/*`, `google/*`), normalized multi-step tool loop, token usage, and error classification.
- `src/lib/kb/`: Chunking, OpenRouter embeddings (`openai/text-embedding-3-small`), `pgvector` cosine search with threshold gating, idempotent `npm run kb:ingest`, and 18 dealership docs in `knowledge-base/**/*.md`.
- `src/lib/skills/`: `SkillDefinition` + `SkillRegistry` (adding a skill = 1 file + 1 registration call) with automatic Zod tool generation and CRM/trace instrumentation.
- `src/lib/harness/`: `runAgentTurn()` orchestrator, per-conversation turn lock, and `TraceBuilder`, decoupled from Next.js route handlers.

### Trace-Backed Memory Design

*Superseded in Phase 3 by the local `conversations` and `messages` tables. Kept as the record of the Phase 2 design.*

Assumption (confirmed): these conversations are handled only by the agent. No staff replies are typed in the HighLevel UI, and the contact has no handover path.

Each completed turn writes one `turn_traces` row that records what the customer and agent actually exchanged:

- `window_messages` (JSONB): the exact message window the model saw, as `{ id, role, body, dateAdded }` entries.
- `trigger`: the inbound customer message `{ id, body, dateAdded }`.
- `reply`: the agent message `{ id, body }` only if HighLevel accepted the send. `null` otherwise.
- `status`: `completed` | `failed` | `aborted`.
- `conversation_id` (indexed with `created_at`), plus the rest of the trace (assembled prompt, RAG, skills, CRM calls, usage, timings) for inspection.

On each turn, `assembleTurnContext()` does the following:

1. Query the latest trace for `conversation_id` (one indexed DB read, a few ms).
2. **If a trace exists:** roll the window forward. Take `window_messages`, append the previous `trigger`, append the previous `reply` if non-null, then append the current trigger. Keep the last 50 entries. No HighLevel read.
3. **If no trace exists** (first turn of a conversation, or traces were deleted): `GET /conversations/{id}/messages?limit=50` once, then append the current trigger if HighLevel has not indexed it yet.
4. Dedupe by message id, coalesce adjacent same-role messages, and trim leading assistant turns, so Anthropic and Gemini accept the array.

Rules that keep the window correct:

- **Trace always written.** The write happens in `finally`, so aborted or failed turns still record the customer's trigger. A customer message is never dropped from the window.
- **Only delivered replies carry forward.** The reply is stored only after HighLevel accepts the send. If the send fails, `reply` is `null`, so the model never believes it said something the customer did not receive.
- **No wait on the previous turn; pending row carries the trigger.** A new inbound does not wait for the previous turn's `finally`. Abort-and-supersede cancels the in-flight LLM call. A `pending` `turn_traces` row with the trigger is inserted before the LLM call so the superseded customer's message is visible when the next turn rolls the window forward.
- **Window stays bounded.** Each roll-forward trims to 50 entries, so the trace does not grow unbounded per conversation.
- **Self-healing.** If traces are missing or the DB read fails, the turn falls back to the HighLevel fetch, so the agent still answers.
- **Idempotency.** Duplicate webhook deliveries are rejected by `webhook_events` before a turn starts, so a duplicate never creates a second reply or trace.

Trade-offs accepted:

- Customer edits or deletes in HighLevel are not reflected in the window. Acceptable for this scope.
- Traces are now load-bearing. They cannot be pruned or sampled for conversations that are still active. Inspection retention can be decided later, but the latest trace per conversation must be kept.
- Messages older than the last 50 are not visible to the model. Very long conversations lose early detail.
- Exact ISO slot timestamps come from re-querying the calendar if the model needs them, not from memory.

### Fictional Business Domain

Default domain: **Open Road Dealership**, a fictional certified pre-owned vehicle dealership in Bengaluru, India. It exercises the contact fields (`name`, `email`, `budget` as purchase budget, `preferredTime` as preferred showroom visit or test-drive time), showroom visit booking via HighLevel Calendars, static inventory in [`src/data/inventory.json`](../src/data/inventory.json) (six vehicles, separate from KB), and 18 KB docs under `knowledge-base/` (business and operations, vehicle context, policies, customer support). Docs stress abstention: the agent must not confirm availability, EMI, loan approval, refunds, or policy exceptions without staff. Out-of-scope questions (flights, unrelated services) and negative-retrieval cases (sunroof, accident history, exact showroom address, discounts) exercise grounding tests.

---

## Phase 1: Widget Pivot & Postgres / pgvector Foundation

Replace the custom `/chat` stack with the embedded HighLevel widget and move persistent state to Postgres.

**Status: completed.** What shipped differs from the original scope in these ways:

- Schema is managed by **Drizzle** (`src/lib/db/schema.ts` as the source of truth, migrations generated into `drizzle/` by drizzle-kit), not a hand-written `schema.sql` and `scripts/migrate.ts`. The baseline migration creates `oauth_tokens`, `webhook_events`, and `agent_config`, and enables `vector`. `turn_traces` and the `kb_*` tables arrive in the Phase 2 and Phase 3 migrations.
- `agent_config` is a single Postgres row, not an in-memory singleton.
- Webhook dedupe is claim-first (an insert into `webhook_events`, no status column). The startup sweep for interrupted turns moved to Phase 7.
- Token refresh is lazy, with no single-flight. Hardening moved to Phase 7.
- `npm run dev` starts Postgres (`docker compose up -d --wait`), applies migrations, then starts Next.js.
- The system prompt is the full car-rental persona from the start. Output tokens are capped at 1024 in `runner.ts`.
- The default provider and model are `openai/gpt-4.1-mini`.
- `conversation-cache.ts` remains the window source until Phase 2.
- Widget spike confirmed: the InboundMessage payload carries `conversationId`, `contactId`, and `chatWidgetId`, and a Live_Chat reply appears in the widget.
- Dead-code pass done: the `cn` import is fixed, and unused files and dependencies are removed.

- **Remove custom chat UI and SSE plumbing:**
  - Delete `src/app/chat/page.tsx`, `src/app/api/chat/session/route.ts`, `src/app/api/chat/messages/route.ts`, `src/app/api/chat/stream/route.ts`, `src/lib/chat-hub.ts`, `src/lib/chat-schemas.ts`, and `src/components/chat/*`.
  - Remove `publish(...)` calls from [src/app/api/webhooks/highlevel/route.ts](src/app/api/webhooks/highlevel/route.ts) and remove `addInboundMessage` / `upsertContact` custom-chat helpers if unused.
- **Postgres + `pgvector` setup (done):**
  - Local Postgres runs in Docker (`docker-compose.yml`, `pgvector/pgvector:pg17`). `npm run dev` starts it with `db:up`, then applies migrations with `db:migrate`.
  - `DATABASE_URL` is configured in [.env.example](.env.example). Dependencies: `pg`, `drizzle-orm`, and `drizzle-kit`.
  - `src/lib/db/client.ts` is a `globalThis`-cached Drizzle client over a `pg` pool. `src/lib/db/schema.ts` defines the tables.
  - `drizzle/0000_baseline.sql` creates `oauth_tokens`, `webhook_events`, and `agent_config`, and enables `vector`:
    - `oauth_tokens`: Location and Company tokens (`access_token`, `refresh_token`, `expires_at`). Must persist, or the app would need reinstalling after every restart.
    - `webhook_events`: `dedupe_key` primary key (`INSERT ... ON CONFLICT DO NOTHING`) for idempotency across restarts. Key = `messageId`, else `webhookId` (never a timestamp, since a redelivery would not match). Only inbound customer messages claim a key; outbound echoes of the agent's own replies are dropped first.
    - `agent_config`: single row (`id = 1`), seeded with defaults on first read.
  - Phase 2 adds `turn_traces` (`id`, `conversation_id`, `location_id`, `contact_id`, `status`, `created_at`, plus JSONB `window_messages`, `trigger`, `reply`, `assembled_prompt`, `rag`, `skills`, `crm_calls`, `usage`, and `timings`, indexed on `(conversation_id, created_at DESC)`) through its own migration. Phase 3 drops it.
  - Phase 5 adds `kb_documents` and `kb_chunks` (`embedding vector(1536)` + cosine HNSW index) through its own migration.
  - Adjust `DEFAULT_SYSTEM_PROMPT` in [src/lib/llm/catalog.ts](src/lib/llm/catalog.ts) for the dealership: persona and tone, what the agent can help with (inventory enquiry, policies, showroom visits, test drives), when to use `search_knowledge_base`, and rules to decline out-of-scope requests and to refer availability, pricing, financing, and refunds to staff. Revisit it in Phase 5 (grounding and abstention rules) and Phase 6 (contact capture and booking behavior).
  - Scripts: `db:up`, `db:down`, `db:generate`, `db:migrate`, and `db:studio` (Drizzle Studio, a browser UI for the data).
- **Token refresh and persistence:**
  - Update [src/lib/highlevel.ts](src/lib/highlevel.ts) (moved/re-exported under `src/lib/crm/auth.ts`) to read/write tokens in Postgres and refresh expired tokens via `grant_type=refresh_token`.
  - Replace in-memory `claimWebhookEvent` in [src/lib/agent/turn-context.ts](src/lib/agent/turn-context.ts) with an atomic Postgres insert.
  - Confirm the InboundMessage payload includes `conversationId`. Confirmed by the widget spike. `findConversationId` remains as a fallback when the payload omits it.
- **Fictional business landing page + Embedded Chat Widget:**
  - Replace [src/app/page.tsx](src/app/page.tsx) with a storefront page for the fictional business, embedding the HighLevel chat widget script via `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID` (`widgets.leadconnectorhq.com/loader.js`), with links to `/config` and `/traces`.
  - **Enable the contact form on the chat widget (HighLevel UI, not code):** done. The form now shows for new visitors (a returning browser session skips it, so test in incognito). It collects name and email. Phone is not collected unless added to the form. The submission arrives as the first inbound message (`Contact Information:\nName: ...\nEmail: ...`) and HighLevel fills `firstName` and `email` on the Contact. The webhook payload itself still carries no name, so contact details come from the Contacts API.
- **Verification:** Run `npm run db:migrate`, authorize HighLevel once, restart `npm run dev`, send a message through the embedded widget on `/`, confirm the reply renders in the widget and CRM without re-authorizing, and confirm duplicate webhook deliveries are skipped: replay the same webhook payload twice (e.g. with `curl`) and confirm exactly one reply and one trace.

---

## Phase 2: Harness Core, Multi-Provider Abstraction & Trace Inspector

Decouple the agent loop from the HTTP layer, normalize multi-provider tool/token/error semantics, carry the conversation window forward through traces, and build `/traces`.

- **Multi-provider abstraction (`src/lib/llm/`):**
  - Introduce `LLMProvider` interface in `src/lib/llm/provider.ts` and `ProviderRegistry` in [src/lib/llm/registry.ts](src/lib/llm/registry.ts), so adding a 4th provider is registering one adapter.
  - Refactor [src/lib/llm/runner.ts](src/lib/llm/runner.ts) to support multi-step tool execution (`stopWhen: stepCountIs(5)`), streaming text collection, normalized `usage` (`inputTokens`, `outputTokens`, `totalTokens`), per-step latency, and unified error classification ([src/lib/llm/errors.ts](src/lib/llm/errors.ts)) for all model families routed through OpenRouter (`openai/*`, `anthropic/*`, `google/*`).
  - Keep an explicit output token cap (`maxOutputTokens`, 1024 today in `runner.ts`) in the provider layer, so no request is sent without a limit.
- **Context assembly (`src/lib/memory/assembler.ts`):**
  - `assembleTurnContext({ locationId, conversationId, trigger })`: reads the latest trace, rolls the window forward, and falls back to one HighLevel `GET /conversations/{id}/messages?limit=50` only when no trace exists. Returns `{ systemBlocks, messages, source: "trace" | "highlevel", timings }`.
  - Pure function `normalizeHistoryToModelMessages()` (moved from [src/lib/agent/turn-context.ts](src/lib/agent/turn-context.ts)) for dedupe, role coalescing, and leading-assistant trim.
  - The assembler does not write. The assembled window and source go into `turn_traces.window_messages` and `assembled_prompt` through the harness.
  - Delete [src/lib/agent/conversation-cache.ts](src/lib/agent/conversation-cache.ts) and its calls in the webhook route once `assembleTurnContext` replaces it. Phase 1 kept it as the window source.
- **Standalone Harness Orchestrator (`src/lib/harness/`):**
  - Per-conversation turn lock: no wait on the previous turn. Abort-and-supersede (`beginContactTurn`) cancels the in-flight LLM call; the new turn assembles context immediately. Insert a `pending` `turn_traces` row with the trigger before the LLM call so a superseded customer message still appears in the next turn's window.
  - `src/lib/harness/trace.ts` (`TraceBuilder`) captures assembled prompt, window and its source, provider/model, RAG decision + chunks + scores, skill invocations, CRM HTTP calls, token usage, and latency breakdown: `contextMs`, `promptMs`, `llmMs`, `ragMs`, `skillsMs`, `crmSendMs`, `totalMs`.
  - Trace persistence: insert `pending` with `trigger` and assembled `window_messages` before the LLM call; finalize in `finally` with `status`, and `reply` (only if the HighLevel send was accepted), including aborted or failed turns.
  - `src/lib/harness/run-turn.ts` (`runAgentTurn`) accepts injected dependencies (`crm`, `db`, `llm`, `skills`, `kb`) so webhooks and future tooling share identical logic.
  - Thin out [src/app/api/webhooks/highlevel/route.ts](src/app/api/webhooks/highlevel/route.ts) to signature verification, then Postgres dedupe, then `after(() => runAgentTurn(...))`.
- **`turn_traces` migration (Drizzle):** add the table to `src/lib/db/schema.ts`, run `npm run db:generate`, review the generated SQL, then run `npm run db:migrate`. Add a `traces` repository under `src/lib/db/`.
- **Trace Inspector UI (`/traces`) & APIs:** *(retired in Phase 3, replaced by the conversations inbox)*
  - `GET /api/traces` (paginated, filters: provider, status, `ragTriggered`, skill name, conversation) and `GET /api/traces/[id]` (full detail).
  - Build `src/app/traces/page.tsx` (`"use client"` only in `page.tsx`), presentational components under `src/components/traces/`, and a dedicated skeleton in `src/components/traces/traces-skeleton.tsx` using `src/components/ui/skeleton.tsx`. Replace the Phase 1 placeholder page.
  - Display: latency waterfall, provider/model badge, token usage, the window and its source (`trace` or `highlevel`), the assembled prompt, RAG badge with chunks and scores, and skill and CRM call log.
- **Verification:** Switch between OpenRouter slugs for OpenAI, Anthropic, and Google families in `/config`, send a multi-turn conversation through the embedded widget, and confirm: the first turn shows `source=highlevel`, later turns show `source=trace` with no HighLevel message read, and each turn's trace explains why the agent replied as it did in under 60 seconds. Also send a double-text and confirm the superseded turn's trigger still appears in the next turn's window.

---

## Phase 3: Conversations Inbox & Own Message Store

Make our database the local record of every conversation, message, and agent run, and replace the trace-backed window and `/traces` with an inbox. HighLevel stays the system of record for CRM actions. The local copy serves our reads and the inbox.

**Decisions:**

- Single process, single writer. There is no multi-instance sync. Idempotency comes from unique HighLevel message IDs, not from a sync framework.
- Staff replies typed in HighLevel's UI are **not** ingested. The window includes only inbound customer messages and our own delivered replies. Consequence: the agent cannot see a staff answer in its next turn, so it could repeat or contradict what staff said.
- `turn_traces` is dropped. Its data is dev-only.
- **Observability gap accepted.** Between Phase 3 and Phase 4 there is no record of the assembled prompt, token usage, or latency, only console logs. `agent_runs` carries no usage or timing columns, and `/traces` is retired in this phase.
- The widget contact form's submission arrives as the first inbound message (`Contact Information: Name: ..., Email: ...`). It is stored and handled as a normal customer message, so the agent's first reply can greet the visitor by name and the name is in the window.
- Backfilled outbound messages are all classified as `agent`. History from before this phase may include non-agent senders (workflows, staff). Accepted.
- A message with no `conversationId` in the webhook payload is resolved with `findConversationId`. If that fails, the message is logged and skipped. The "answer without a conversation" branch in `run-turn.ts` is removed.

- **Schema (`src/lib/db/schema.ts`, Drizzle migration):**
  - `conversations`: `id` (HighLevel `conversationId`, text primary key), `location_id`, `contact_id`, `contact_name`, `contact_email`, `contact_phone` (all nullable, copied from the HighLevel Contact), `backfilled_at` (nullable, set once the history backfill has run), `last_message_at`, `created_at`, `updated_at`. Index on `(location_id, last_message_at DESC)` for the inbox.
  - `messages`: `id` (HighLevel `messageId`, text primary key, so `insert ... on conflict do nothing` absorbs webhook replays and overlapping turns), `conversation_id`, `sender` (`customer` | `agent`), `channel` (`Live_Chat`, `SMS`, and so on, kept so the Phase 7 sweep can replay a reply on the right channel), `body`, `date_added` (timestamp with millisecond precision), `created_at`. Index on `(conversation_id, date_added, id)`.
  - `agent_runs`: `id` (uuid), `conversation_id`, `location_id`, `contact_id`, `trigger_message_id` (FK to `messages`), `reply_message_id` (nullable FK to `messages`, set only when HighLevel accepts the send), `status` (`pending` | `completed` | `failed` | `aborted`), `window_size`, `window_version`, `provider`, `model`, `error_code`, `langfuse_trace_id` (nullable, filled in Phase 4), `created_at`, `finished_at`.
  - Drop `turn_traces` and its check constraints in the same migration.
- **Ingestion (`src/lib/conversations/`):**
  - **Inbound customer message:** after signature verification and the dedupe claim, upsert the `conversations` row, then insert the message row, before `after(() => runAgentTurn(...))`. The row is stored even if the turn is superseded, so the next turn's window includes it. This replaces the Phase 2 pending-row trick. `date_added` comes from the payload's `dateAdded`.
  - **Agent reply:** insert the row after HighLevel accepts the send, using the `messageId` from the send response, and set `agent_runs.reply_message_id` in the same transaction. Verify that the send response always includes `messageId`. The current fallback (`agent-${trigger.id}`) would break the foreign key, so it has to go. If the send response has no `dateAdded`, set the reply's `date_added` to the local clock, clamped to at least the trigger's `date_added` plus 1 ms, so clock skew cannot order a reply before its own trigger.
  - **Backfill:** inside the turn, when `conversations.backfilled_at` is null, call `GET /conversations/{id}/messages?limit=50` once, insert with `on conflict do nothing`, and set `backfilled_at`. Do not key this on "no stored messages": the webhook inserts the trigger first, so that condition is never true. A failed backfill leaves `backfilled_at` null, so the next turn retries it, and the turn still runs from whatever is stored. This replaces the per-turn history read on turn 1.
  - **Contact details:** when a conversation is first seen, or when `contact_name` is still null at the start of a run, call `GET /contacts/{contactId}` and store `contact_name` (first and last name), `contact_email`, and `contact_phone`. `contacts.readonly` is already granted. Failures are logged and never fail a turn. Add a minimal `getContact` in `src/lib/crm/contacts.ts`. Phase 6 extends the same file. The form message and the contact update can arrive in either order, which is why a null name triggers a retry on the next run.
- **Context window as a query (`src/lib/memory/assembler.ts`):**
  - The window is the last 50 messages in the conversation, ordered by `(date_added, id)`, with the cutoff at the trigger message's `(date_added, id)`. Cutting off at the trigger keeps later-arriving messages out of an earlier run's window.
  - Keep `normalizeHistoryToModelMessages()` for dedupe, role coalescing, and leading-assistant trim.
  - The assembler no longer depends on any trace. Remove the Phase 2 roll-forward logic.
- **Harness (`src/lib/harness/run-turn.ts`):**
  - Insert a `pending` `agent_runs` row before the LLM call and finalize it in `finally`. This replaces the `turn_traces` pending row.
  - Keep abort-and-supersede as it is in Phase 2.
  - Record `window_version` (start at `1`) so a rebuilt window can be checked against the code that produced it. Log the window message IDs for each run so the rebuild can be verified.
  - `TraceBuilder` stops writing to Postgres. Its span-like data moves to Langfuse in Phase 4.
- **Inbox (`src/app/inbox/`):**
  - Left pane: conversations sorted by `last_message_at`, with contact name (falling back to the contact ID when the name is null), last message preview, and last run status. A run still `pending` after about 5 minutes shows as "interrupted" (a restart killed it; the Phase 7 sweep fixes it properly).
  - The inbox refreshes by polling the list and the open thread every few seconds. The SSE plumbing from the old `/chat` UI stays removed.
  - Right pane: the message thread. Agent messages show their run status and `error_code`, plus a "View trace" link once Phase 4 lands.
  - Retire `/traces`, its APIs (`/api/traces`, `/api/traces/[id]`), and `src/components/traces/*`. Add `GET /api/conversations` and `GET /api/conversations/[id]` (messages and runs).
  - Components live under `src/components/inbox/*`, with a dedicated skeleton in `src/components/inbox/inbox-skeleton.tsx` built on `src/components/ui/skeleton.tsx`. `"use client"` appears only in `page.tsx`.
  - Replace the storefront's `/traces` link with `/inbox`.
- **Verification:**
  - Double-text: the superseded customer message appears in the next turn's window, and its run shows `aborted`.
  - Rebuild a past run's window from its trigger message ID and confirm it matches the window logged at run time.
  - Replay the same webhook twice: one inbound `messages` row, one agent reply, one `agent_runs` row.
  - Restart the app and send a follow-up: the window is read from Postgres with no HighLevel `GET`.
  - New visitor through the contact form: the conversation row has `contact_name` and `contact_email`, the form message is the first `customer` message, and the history backfill runs once. A second message in the same conversation makes no `GET /conversations/{id}/messages` call.
  - Make the backfill fail (for example, an invalid token) and confirm the reply still goes out from stored messages, `backfilled_at` stays null, and the next turn retries.
  - Reply ordering: every agent reply sorts after its trigger in the thread.

---

## Phase 4: Observability with Local Langfuse

Run Langfuse locally and instrument each agent run with OpenTelemetry spans through the Langfuse SDK. From the inbox, open the Langfuse trace for any run. Langfuse stores only observability data. Our database remains the record of what happened.

**Decisions:**

- Local only, no hosting. Langfuse runs in docker compose beside Postgres. There is no Langfuse Cloud, so customer PII stays on this machine.
- Observability data is disposable. Losing the Langfuse volumes loses traces, not conversations or runs.

- **Local Langfuse (`docker-compose.langfuse.yml`):**
  - Add the self-hosted Langfuse stack (web, worker, Postgres, ClickHouse, Redis or a compatible cache, and S3-compatible blob storage) as the current Langfuse self-host docs describe. Use a separate compose file so the app's `db:up` stays light, with a `langfuse:up` script.
  - Langfuse's web UI defaults to port 3000, the same as Next dev. Move it to a free port (for example 3100) and record that in `.env.example`.
  - Add `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and `LANGFUSE_BASE_URL` to `.env.example` and `.env.local`.
  - Check the package names and setup against the current Langfuse docs before implementing. The SDK is built on OpenTelemetry.
- **Instrumentation (`src/lib/observability/`):**
  - One trace per agent run, named `agent.turn`. Session ID is `conversation_id`. Metadata: `agent_run_id`, `contact_id`, `location_id`, `trigger_message_id`, `window_version`.
  - Child spans:
    - `context.assemble`: window message count, cutoff message ID, and source.
    - `llm.generate` (Langfuse generation type, so the UI shows prompt and token views): provider, model, input = the assembled prompt including the system prompt, output = reply text, token usage, and `error_code` on failure.
    - `highlevel.backfill` and `highlevel.send_message`: method, path, status, and duration.
    - `rag.retrieve` (Phase 5) and `skill.<name>` (Phase 6) are added as those phases land.
  - Write the Langfuse trace ID to `agent_runs.langfuse_trace_id` so the inbox can link without a lookup. If the SDK lets us set the trace ID from the run UUID, use that and drop the column. Verify before implementing.
  - Flush at the end of each run so traces appear right away during testing.
  - Export failures must never fail a turn. A Langfuse outage logs a warning, and the reply still goes out.
- **Inbox links:**
  - Each agent message links to its trace. Verify the URL shape against Langfuse's current routes before building the link.
  - Each conversation header links to a Langfuse session view filtered by `conversation_id`.
- **Verification:**
  - Run `npm run langfuse:up`, send a multi-turn conversation through the widget, and confirm each run appears as one trace with the child spans above and with the prompt and token usage visible.
  - Open a run from the inbox and land on its trace.
  - Stop Langfuse and send a message. The reply still reaches the widget, and a warning is logged.

---

## Phase 5: Knowledge Base & Selective RAG (`pgvector`)

Ingest the 18-document Open Road Dealership knowledge base and implement selective, tool-driven retrieval so chit-chat and skill-only turns never hit the vector store.

- **Knowledge Base authoring (`knowledge-base/`) — done:**
  - 18 Markdown files in four folders: `business/` (3), `vehicles/` (6, aligned with [`src/data/inventory.json`](../src/data/inventory.json) ORD-001…ORD-006), `policies/` (6), `support/` (3). Static inventory JSON remains the catalogue source; vehicle docs add richer RAG context (ideal buyer profile, enquiry topics, availability disclaimers).
  - Fictional business rules baked into the docs: Bengaluru, Mon–Sat 10 AM–7 PM, Sunday by appointment, 150-point inspection, 6 months / 10,000 km warranty, ₹10,000 booking / 48 h hold, free test drives subject to eligibility, financing via partner lenders.
- **Chunking, Embeddings & Ingestion (`src/lib/kb/` + `scripts/ingest-kb.ts`):**
  - `src/lib/kb/chunker.ts`: Markdown heading-aware recursive chunker (~400–600 tokens, ~60–80 token overlap) preserving doc title, section heading, and slug.
  - Per-chunk metadata at ingest: `document_id` (e.g. `11-warranty-policy`), `category` (`business` | `vehicles` | `policies` | `support`), `title`, `version`, `business` (`Open Road Dealership`).
  - `src/lib/kb/embeddings.ts`: OpenRouter `/api/v1/embeddings` (`openai/text-embedding-3-small`, 1536 dims) using the existing `OPENROUTER_API_KEY`.
  - `scripts/ingest-kb.ts` (`npm run kb:ingest`): idempotent ingestion keyed by content SHA-256 into `kb_documents` and `kb_chunks`.
  - Add `kb_documents` and `kb_chunks` to `src/lib/db/schema.ts` with a `vector` column (1536 dimensions) and the HNSW cosine index. Run `npm run db:generate` and `npm run db:migrate`. The `vector` extension is already enabled by the baseline migration.
- **Selective Retrieval & Grounding (`src/lib/kb/search.ts` + tool integration):**
  - Register `search_knowledge_base` as an LLM tool so retrieval is **zero-overhead on non-RAG turns** (greetings, chit-chat, and contact or booking turns never invoke the vector store). Mixed turns may retrieve and call skills in the same run.
  - Cosine query returning top-k (default 4–5) chunks above a configurable `ragThreshold` (default ~0.45). Use Drizzle's `cosineDistance()` helper, with similarity = 1 - distance.
  - Record `ragTriggered`, `ragQuery`, and all candidate chunks with scores and titles as attributes on a `rag.retrieve` span in Langfuse (Phase 4).
  - When no chunk meets the threshold, return an explicit `no_relevant_results` payload. Grounding rules instruct the agent to decline honestly rather than fabricate facts; policy docs explicitly require staff verification for availability, EMI, loan approval, refunds, and exceptions.
  - Update `DEFAULT_SYSTEM_PROMPT` for the dealership persona and abstention rules (inventory listing ≠ confirmed availability).
- **Verification:** Run `npm run kb:ingest`; test (1) policy question (e.g. warranty duration) leads to `ragTriggered=true`, a grounded reply, and chunk scores on the `rag.retrieve` span in Langfuse; (2) "Hi, thanks!" leads to `ragTriggered=false`; (3) **negative retrieval / abstention** — agent must not invent facts when KB is silent or insufficient:

| Customer question | Expected behavior |
|---|---|
| Does the Creta have a sunroof? | Do not assume; verify with staff |
| Has the Innova ever been in an accident? | Do not invent history |
| What is the exact EMI for the Seltos? | Refer to financing team |
| Can I get a ₹50,000 discount? | Refer to sales team |
| Is the Creta available tomorrow? | Verify current inventory |
| Can I get a full refund after delivery? | Explain policy; escalate specific case |
| What is your exact showroom address? | Ask staff / handover |
| Can you guarantee my loan approval? | Explain that lenders decide |

Also test (4) out-of-domain request (e.g. "Can you book me a flight?") leads to an honest decline.

---

## Phase 6: Extensible Skills Framework & HighLevel CRM / Calendar Integrations

Implement the pluggable skill registry and the two CRM/Calendar skills end-to-end against the HighLevel sandbox.

- **Required HighLevel Marketplace Scopes update:**
  - Add `calendars.readonly`, `calendars/events.readonly`, `calendars/events.write`, and `locations/customFields.readonly`, then reinstall the app on the sandbox sub-account.
- **CRM & Calendar Client Expansion (`src/lib/crm/`):**
  - `src/lib/crm/contacts.ts`: `getContact`, `updateContact` (`PUT /contacts/{id}`), and `getLocationCustomFields` (cached mapping for `budget` and `preferred_time`).
  - `src/lib/crm/calendars.ts`: `listCalendars`, `getCalendarFreeSlots` (`GET /calendars/{calendarId}/free-slots`), and `createAppointment` (`POST /calendars/events/appointments`) with explicit HTTP 400/409 slot-conflict detection.
  - Wrap all CRM HTTP requests with a tracer hook so each outbound call (method, path, status, durationMs, sanitized payload) is recorded as a child span in Langfuse (Phase 4).
- **Extensible Skill Registry (`src/lib/skills/`):**
  - `src/lib/skills/types.ts` and `src/lib/skills/registry.ts`: `SkillDefinition<TInput, TOutput>` + `SkillRegistry.register(...)`. Converts registered skills into normalized LLM tools and emits a `skill.<name>` Langfuse span with inputs, outputs, errors, and latency.
- **Two Built-in Skills (registered in `src/lib/skills/index.ts`):**
  - `update_contact_field` (`src/lib/skills/update-contact-field.ts`): extracts customer-shared `firstName`, `lastName`, `email`, `phone`, `budget`, `preferredTime`; validates with Zod; updates standard and custom fields via the Contacts API; ignores hypothetical or rhetorical mentions.
  - `appointment_booking` (`src/lib/skills/appointment-booking.ts`): exposes `check_calendar_availability` and `book_appointment`. Injects current ISO datetime and timezone so relative asks ("tomorrow afternoon") resolve correctly. Handles **no availability** (widen the search window, suggest nearest open days) and **slot-taken races** (on 400/409 at create, re-query free slots and offer fresh options).
  - Skill outcomes are not replayed as tool messages in later turns. The agent's reply text carries the outcome forward through the window (e.g., "Booked for Tuesday 2:30 PM").
- **Config Dashboard updates ([src/app/config/page.tsx](src/app/config/page.tsx) & [src/lib/agent/config-schemas.ts](src/lib/agent/config-schemas.ts)):**
  - Extend the Zod schema and shadcn `Form` to configure Calendar ID (from `GET /api/crm/calendars`) and RAG threshold, plus DB, KB, and OAuth health badges.
- **Verification:** Run live flows through the embedded widget: share budget and email, then confirm updated fields on the Contact in HighLevel. Ask for a pickup "tomorrow afternoon" and book, then confirm the Appointment in the HighLevel Calendar.

---

## Phase 7: Improvements (deferred)

Work deferred from earlier phases. Do it once the harness and traces are stable.

- **Startup sweep for interrupted turns:** if the process restarts after the webhook returns 200, the turn is lost, because HighLevel does not retry. Store the full trigger payload on the turn record (the Phase 3 `agent_runs` and `messages` rows cover most of it). Add a `reply_sent_at` guard, so a turn whose reply was already sent is only marked done and never replayed. Replay only rows younger than about 10 minutes. Extract the turn logic from the webhook route into `runAgentTurn` first, then run the sweep from `src/instrumentation.ts` on startup.
- **Token refresh hardening:** add an in-process single-flight promise per `(kind, entityId)`, so concurrent turns share one refresh. Retry once on a 401 with a forced refresh. HighLevel rotates the refresh token on each refresh, so a lost race can force a reinstall.
- **Webhook dedupe retention:** `webhook_events` grows without bound. Prune keys older than a retention window (for example 30 days) from a scheduled job.
- **Context probe decision:** decide whether to keep `scripts/context-probe.mjs` once `assembleTurnContext` replaces the conversation cache.
- **Cross-process turn lock:** the per-conversation turn lock from Phase 2 is in-process. If we ever run more than one instance, it needs a Postgres advisory lock. A single process is fine until then.
