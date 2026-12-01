# Engineering

Architecture, data model, observability, and engineering trade-offs. Product behavior is in [product.md](product.md). Phase history is in [phases.md](phases.md).

## System flow

```mermaid
flowchart TD
  Widget[ChatWidget_on_storefront] --> GHL[HighLevel]
  GHL -->|InboundMessage| WH[POST_webhooks_highlevel]
  WH --> Dedupe[webhook_events_claim]
  Dedupe --> Ingest[conversations_and_messages]
  Ingest --> After[after_runAgentTurn]
  After --> Harness[runAgentTurn]
  Harness --> Ctx[assembleTurnContext]
  Ctx --> LLM[OpenRouter_tool_loop]
  LLM --> RAG[search_knowledge_base]
  LLM --> Skills[SkillRegistry]
  Skills --> CRM[HighLevel_CRM_Calendar]
  LLM --> Send[POST_conversations_messages]
  Send --> GHL
  Harness --> Runs[agent_runs]
  Harness --> LF[Langfuse]
  Inbox[developers_inbox] --> Runs
  Inbox --> LF
```

## Turn sequence

```mermaid
sequenceDiagram
  participant WH as WebhookHandler
  participant DB as Postgres
  participant Run as runAgentTurn
  participant GHL as HighLevelAPI
  participant LLM as OpenRouter

  WH->>DB: claim webhook_events
  WH->>DB: recordInboundMessage
  WH->>WH: return 200
  WH->>Run: after runAgentTurn
  Run->>DB: insert agent_runs pending
  Run->>GHL: syncSessionUrlToContact if needed
  Run->>GHL: GET contact if needed
  Run->>GHL: GET messages if backfilled_at null
  Run->>DB: backfill rows set backfilled_at
  Run->>DB: query window up to trigger
  Run->>LLM: streamAgentTurn with skills
  Run->>GHL: POST conversations/messages
  Run->>DB: agent message reply_message_id
  Run->>DB: finalize agent_runs
```

Order inside `runAgentTurn` (see `src/lib/harness/run-turn.ts`): pending run row → handover gate → `ensureContact` → **session URL sync** → backfill span → assemble context → skill resolution → LLM → send → `recordAgentReply` → finalize in `finally`. Handover commits `handed_over_at` only after send succeeds.

## Trace shape (Langfuse)

When `LANGFUSE_*` keys are set, a typical successful turn produces a hierarchy like this (exact AI SDK observation names vary by provider slug):

```mermaid
flowchart TD
  WHin[webhook_inbound] --> AT[agent_turn]
  AT --> Sync[crm_sync_session_url]
  AT --> BF[highlevel_backfill]
  AT --> Asm[context_assemble]
  AT --> Gen[llm_generate]
  Gen --> Step[step_SPAN]
  Step --> Chat[chat_GENERATION]
  AT --> RAG[rag_retrieve]
  AT --> Tool[TOOL_per_tool_call]
  AT --> Send[highlevel_send_message]
```

| Span / observation | Where |
| --- | --- |
| `webhook.inbound` | `src/lib/observability/webhook-inbound-trace.ts` |
| `agent.turn` | `withAgentTurnTrace` |
| `crm.sync_session_url` | `src/lib/crm/session-link.ts` |
| `highlevel.backfill`, `context.assemble`, `highlevel.send_message` | `run-turn.ts` |
| `rag.retrieve`, `rag.embed_query` | `src/lib/kb/search.ts`, `embeddings.ts` |
| `highlevel.contacts.*`, `highlevel.calendars.*`, `highlevel.users.list` | `src/lib/crm/*` |
| `llm.generate` + tool/chat children | AI SDK telemetry in `src/lib/llm/runner.ts` |

Session id = `conversationId`. Trace id is stored on `agent_runs.langfuse_trace_id` for inbox links.

## Module map

| Area | Path | Role |
| --- | --- | --- |
| Webhook | `src/app/api/webhooks/highlevel/route.ts` | Verify, dedupe, ingest, `after(runAgentTurn)` |
| Harness | `src/lib/harness/run-turn.ts` | Turn orchestration |
| Memory | `src/lib/memory/assembler.ts` | 50-message window from `messages` |
| Ingest | `src/lib/conversations/ingest.ts` | Inbound, backfill, agent reply rows |
| LLM | `src/lib/llm/` | OpenRouter adapter, multi-step tool loop |
| Skills | `src/lib/skills/` | Registry, tools, `prepareStep`, terminal tools |
| KB | `src/lib/kb/` | Chunk, embed, search |
| CRM | `src/lib/crm/` | OAuth, contacts, calendars, users |
| DB | `src/lib/db/` | Drizzle schema and repositories |
| Observability | `src/lib/observability/` | Langfuse / OTel wrappers |

## Data model (Postgres)

| Table | Purpose |
| --- | --- |
| `oauth_tokens` | Location (and agency) tokens |
| `webhook_events` | Idempotency keys for webhooks |
| `agent_config` | Single-row model + system prompt |
| `conversations` | Thread metadata, backfill marker, handover fields, session URL sync marker |
| `messages` | Customer + agent bodies; `parts` JSONB for tool replay |
| `agent_runs` | Per-turn status, provider, tokens, errors, `langfuse_trace_id` |
| `skills`, `tool_settings` | Enabled skills and per-tool settings |
| `kb_documents`, `kb_chunks` | Ingested KB + `vector(1536)` |

`turn_traces` existed in Phase 2 and was **dropped** in migration `0002_conversations_inbox.sql`.

## Observability and Langfuse

**Run locally:** `npm run langfuse:up` (profile in `docker-compose.yml`; UI at `http://localhost:3100`). App keys in `.env.example` match docker `LANGFUSE_INIT_*` for project `convo-agent`.

**Bootstrap:** `src/instrumentation.ts` → `instrumentation-node.ts` starts `NodeSDK` with Langfuse span processor and Vercel AI SDK integration. If keys are missing, tracing is a no-op.

**Reliability:** Flush in `finally` on each turn; Langfuse export errors are caught and logged — **never fail the customer reply**.

**Inbox:** Links built in `src/lib/observability/links.ts` from `NEXT_PUBLIC_LANGFUSE_BASE_URL` and `NEXT_PUBLIC_LANGFUSE_PROJECT_ID`.

**CRM session link:** After `ensureContact`, `syncSessionUrlToContact` writes the session URL once (`session_url_synced_at` on `conversations`). Requires manual custom field in HighLevel; best-effort only.

**Evals:** `npm run eval:retrieval -- --langfuse` can publish dataset runs and scores (optional; JSON/HTML reports remain source of truth).

**Caveats**

- Prompts and customer text are recorded in Langfuse (`recordInputs` / `recordOutputs`) — acceptable locally; review before any shared deployment.
- Trace and session pages require project login (not public).
- OTel metrics/log exporters disabled (`OTEL_*_EXPORTER=none`) to reduce noise; traces only.
- Unsampled `traceparent` on webhooks required `AlwaysOnSampler` + optional `ROOT_CONTEXT` detach when no inbound root.

**Optional debug:** `node scripts/context-probe.mjs` fires sequential synthetic webhooks (with `SKIP_WEBHOOK_VERIFY=true`) to exercise dedupe and window logs.

## Engineering decisions and trade-offs

| Decision | Trade-off |
| --- | --- |
| Claim-first dedupe in `webhook_events` | Duplicate webhooks never start a second turn; must release claim on ingest failure |
| Return 200 before `after()` | Fast HighLevel ACK; turn loss on crash until Phase 7 sweep |
| Abort-and-supersede per contact | Double-text gets one reply; prior run often `aborted` |
| Own message store + one-time backfill | Avoids per-turn HighLevel history GET; staff UI replies invisible |
| OpenRouter single API key, three families | Simple config; vendor coupling to OpenRouter |
| Tool results in `messages.parts` | Correct replay for booking slots; larger rows |
| Inline skill instructions (no lazy load) | Higher prompt size; avoided extra latency of load step |
| `BUSINESS_TIMEZONE` = IST fixed | No per-location timezone setting |
| Lazy OAuth refresh, no single-flight | Rare duplicate refresh races until Phase 7 |
| In-process turn lock | Unsafe for horizontal scale without advisory lock |

## Known gaps (Phase 7 and follow-ups)

- Startup sweep for `agent_runs` stuck in `pending`.
- Handover race: message between send success and `handed_over_at` commit may get one extra reply.
- CRM tag/owner may apply before a failed closing send (idempotent but untidy).
- Booking eval: no `--fail-under`; report-only for quality (infra/preflight still exit 1).