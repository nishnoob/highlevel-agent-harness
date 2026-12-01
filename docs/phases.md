# Build phases

Short history of how the harness evolved. Detailed day-by-day notes live in [builders-log/](../builders-log/).

| Phase | Status | One line |
| --- | --- | --- |
| 0 — Custom `/chat` + SSE | Superseded | Prototype UI proved webhook echo; no local DB |
| 1 — Widget + Postgres | Done | Embedded widget, OAuth, dedupe, Drizzle + pgvector |
| 2 — Harness + `turn_traces` | Superseded | `runAgentTurn`, trace-backed window, `/traces` inspector |
| 3 — Conversations inbox | Done | Own `conversations` / `messages` / `agent_runs`; `/developers/inbox` |
| 4 — Langfuse | Done | OTel traces, inbox links, trace id on runs |
| 5 — KB + RAG | Done | 18 docs, `npm run kb:ingest`, selective `search_knowledge_base` |
| 6 — Skills + CRM/Calendar | Done | Registry, booking, contact fields, handover, session URL on contact |
| 7 — Hardening | Planned | Startup sweep, token single-flight, webhook retention, multi-instance lock |

---

## Phase 0 — Custom chat (superseded)

Built a standalone `/chat` with SSE and HighLevel as the only message store. Proved OAuth, inbound API, and webhook echo. Deliberately dropped when the assignment direction moved to the **real embedded widget** and a **harness** focus rather than chat UI work.

## Phase 1 — Widget pivot and Postgres

Removed custom chat; added **Open Road** storefront with embedded Live Chat. Persistent state: `oauth_tokens`, `webhook_events`, `agent_config` in Postgres with Drizzle migrations. Claim-first webhook dedupe. In-memory OAuth was replaced by DB-backed tokens with lazy refresh.

## Phase 2 — Harness core (superseded by Phase 3)

Extracted `runAgentTurn()` from the webhook route. Conversation memory lived in **`turn_traces`** (roll-forward window, HighLevel `GET` only when no trace). Abort-and-supersede on double-text; pending trace row before the LLM call so superseded customer text is not lost. Shipped `/traces` inspector for local debugging (ungated; customer PII).

**Product call:** no customer-facing streaming; last-50 message window, no summarization.

## Phase 3 — Conversations inbox

Replaced trace-backed memory with **`conversations`**, **`messages`**, and **`agent_runs`**. Inbound rows are written **before** `after()`, dedupe released on ingest failure (500 for retry). One-time HighLevel message backfill per conversation, then the window is **recomputed from Postgres** (50 messages up to the trigger). Retired `/traces` and trace JSONB in favor of **`/developers/inbox`** (list + thread, run status on agent bubbles).

**Trade-off:** staff replies typed only in HighLevel are not ingested; the agent cannot see them on the next turn.

## Phase 4 — Local Langfuse

Self-hosted Langfuse via `docker compose --profile langfuse` (UI on port **3100**). One **`agent.turn`** observation per run (nested under **`webhook.inbound`** when tracing is enabled), session id = `conversationId`, `langfuse_trace_id` on `agent_runs`. Child spans for backfill, context assembly, LLM generation (via AI SDK telemetry), RAG, CRM calls, and send. Inbox: session link, observability entry point, **View trace** on replies. Export failures never block replies.

## Phase 5 — Knowledge base and selective RAG

Eighteen dealership Markdown files under `knowledge-base/`, ingested into **`kb_documents`** / **`kb_chunks`** with pgvector. `search_knowledge_base` is a tool so greetings and skill-only turns avoid the vector store. Abstention rules in docs and prompt: no inventing EMI, availability, refunds, or policy exceptions.

## Phase 6 — Skills, booking, handover

**6.0 — Registry:** Tools and skills as separate registries; `prepareStep` enforces tool order (e.g. availability before book). Tool results stored on **`messages.parts`** and replayed in the window. Booking uses live HighLevel calendars; confirm-before-book in skill text; slots formatted for customers in IST.

**6.1 — Human handover:** Terminal `handover_to_human` tool; CRM tag + owner; **hard disconnect** after send (`handed_over_at`) so later customer messages are ignored. Inbox shows handover badge and summary.

**6.2 — Session URL on contact:** Once per conversation, sync Langfuse session URL to custom field `contact.langfuse_session_url` (manual field in each location).

**Deferred experiment:** progressive `load_skill` catalog was built and **reverted** — extra LLM step deemed too costly (not formally benchmarked).

## Phase 7 — Hardening (not started)

Deferred: interrupted-turn startup sweep, OAuth refresh single-flight and 401 retry, `webhook_events` retention, optional removal of `context-probe.mjs`, Postgres advisory lock if multiple app instances run.

## Eval suites (post-Phase 6)

Three suites against the **real production webhook** and HighLevel sandbox: retrieval (28 cases), handover (27), booking (22 × 3 providers). Documented in [docs/qa.md](qa.md) and [evals/README.md](../evals/README.md). `npm run eval:all` runs all three once per case per provider.