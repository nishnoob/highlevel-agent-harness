# Phase 3 — End-to-end message and turn flow

Companion to [phase-3-conversations-inbox.md](phase-3-conversations-inbox.md) (what shipped). This entry explains **what actually happens** on each customer message after Phase 3.

Living overview: [highlevel-agent-harness-plan.md](highlevel-agent-harness-plan.md).

## Who owns what

| Layer | Responsibility |
| --- | --- |
| **HighLevel** | Widget UI, CRM contacts, delivery of replies to the customer |
| **Postgres** | Local copy: `conversations`, `messages`, `agent_runs` |
| **Harness** (`runAgentTurn`) | Window from DB → LLM → send reply → record run |
| **Langfuse** | Not yet (Phase 4). Prompts and token usage are **console logs only** until then |

Phase 2 kept conversation memory in `turn_traces` and inspection on `/traces`. Phase 3 drops that table. Memory is **`messages`**; run metadata is **`agent_runs`**; humans use **`/inbox`**.

## Module map

| Step | Code |
| --- | --- |
| Webhook entry | `src/app/api/webhooks/highlevel/route.ts` |
| Dedupe claim / release | `src/lib/db/webhooks.ts`, `src/lib/agent/turn-context.ts` |
| Inbound + reply persistence | `src/lib/conversations/ingest.ts` |
| Turn orchestration | `src/lib/harness/run-turn.ts` |
| Window query | `src/lib/memory/assembler.ts` |
| HighLevel HTTP | `src/lib/highlevel.ts`, `src/lib/crm/contacts.ts` |
| Inbox UI | `src/app/inbox/page.tsx`, `GET /api/conversations` |

---

## 1. Customer sends a message (widget → webhook)

HighLevel delivers **InboundMessage** to `POST /api/webhooks/highlevel`.

```mermaid
flowchart LR
  Widget[Chat widget] --> GHL[HighLevel]
  GHL --> WH[Webhook handler]
  WH --> Dedupe[webhook_events claim]
  Dedupe --> Ingest[upsert conversation + insert message]
  Ingest --> After[after runAgentTurn]
```

1. **Signature** — verified unless `SKIP_WEBHOOK_VERIFY=true`.
2. **Filter** — only `type=InboundMessage` and `direction=inbound` for a supported channel (e.g. Live_Chat).
3. **Dedupe** — `INSERT` into `webhook_events` with key `msg:{messageId}` (or `wh:{webhookId}`). Duplicate → `{"duplicate":true}`, no turn.
4. **Conversation id** — from payload, else `findConversationId(locationId, contactId)`. If still missing → log and **ignore** (no agent).
5. **Ingest (synchronous, before `after()`)** — `recordInboundMessage`:
   - Upsert **`conversations`** (`location_id`, `contact_id`, `last_message_at`).
   - Insert **`messages`** row: `sender=customer`, HighLevel `messageId` as primary key, `body`, `date_added` from payload `dateAdded`, `channel` from reply type.
   - `ON CONFLICT DO NOTHING` on message id if the same id is seen again.
6. **Ingest failure** — delete dedupe key (`releaseWebhookEvent`), return **500** so HighLevel can retry.
7. **Success** — return **200** immediately; `after()` runs `runAgentTurn` in the background.

**Contact form:** The first message may be `Contact Information:\nName: …\nEmail: …`. It is stored as a normal customer message. Name and email on the conversation row come from **`GET /contacts/{contactId}`** during the turn (`ensureContact`), not from the webhook JSON.

**Turn lock:** `beginContactTurn(contactId)` aborts any in-flight LLM for that contact so rapid double-texts do not interleave two replies.

---

## 2. Agent turn (`runAgentTurn`)

```mermaid
sequenceDiagram
  participant Run as runAgentTurn
  participant DB as Postgres
  participant GHL as HighLevel API
  participant LLM as OpenRouter

  Run->>DB: insert agent_runs pending
  Run->>GHL: GET contact if contact_name null
  Run->>GHL: GET messages if backfilled_at null
  Run->>DB: insert backfill rows, set backfilled_at
  Run->>DB: query window up to trigger
  Run->>LLM: streamAgentTurn
  Run->>GHL: POST conversations/messages
  Run->>DB: insert agent message, reply_message_id
  Run->>DB: finalize agent_runs
```

Order inside `runAgentTurn`:

1. **`insertPendingRun`** — `agent_runs` with `status=pending`, `trigger_message_id` = the inbound row inserted in step 1.
2. **`ensureContact`** — If `conversations.contact_name` is null, call Contacts API and update name, email, phone. Errors are logged; turn continues.
3. **`ensureBackfilled`** — If `conversations.backfilled_at` is null:
   - One `GET /conversations/{id}/messages?limit=50`.
   - Insert rows with `on conflict do nothing` (outbound history → `sender=agent`).
   - Set `backfilled_at`. On failure, leave null; next turn retries. Turn still proceeds with whatever is already in `messages` (including the webhook trigger).
4. **`assembleTurnContext`** — No trace roll-forward. Load trigger row; query **last 50** messages where `(date_added, id) <= (trigger.date_added, trigger.id)`; map customer → user, agent → assistant; `normalizeHistoryToModelMessages`. Log: `[context] run=… window=[msgIds…]`.
5. **`setRunAssembly`** — `window_size`, `window_version=1` on the run row.
6. **Abort checks** — If superseded, exit with `status=aborted` (customer message is already in DB for the next turn).
7. **`streamAgentTurn`** — LLM with assembled messages.
8. **`sendConversationMessage`** — POST reply to HighLevel.
9. **`recordAgentReply`** — Transaction: insert agent `messages` row, set `agent_runs.reply_message_id`, bump `last_message_at`. Reply `date_added` from send response if present, else local time clamped after trigger. Missing `messageId` → id `local-{runId}`, `error_code=reply_id_missing`.
10. **`finalizeRun` in `finally`** — `completed` | `failed` | `aborted`, `error_code`, `finished_at`. Log: `[run] id=… status=… tokens=…`.

There is **no** code path that replies when `conversationId` is unknown.

---

## 3. How the model’s “memory” works on turn 2+

| Turn | Window source |
| --- | --- |
| First message in a new conversation (local DB) | Trigger row + optional backfill GET once |
| Later messages | **Postgres only**, after `backfilled_at` is set |

You should see **`[highlevel] GET /conversations/.../messages`** at most **once per conversation** (until backfill succeeds). Follow-ups should show only `[context]` with no history GET.

The window is **not** stored as JSON. It is **recomputed** each turn from `messages`, cut off at the **trigger** so messages that arrive after that trigger do not leak into an older run’s context (important for aborted superseded turns).

---

## 4. What `/inbox` shows

- **Left column** — Conversations ordered by `last_message_at`; contact name (fallback: `contact_id`); last message preview; badge from latest `agent_runs.status` (`interrupted` if `pending` for ~5+ minutes).
- **Right column** — Full thread from `messages`. Agent bubbles join run metadata via `reply_message_id` (status, `error_code`).
- **Refresh** — Poll every 3 seconds (no SSE).

Storefront and `/config` link to `/inbox`. `/traces` is removed.

---

## 5. Console lines to watch

| Log prefix | Meaning |
| --- | --- |
| `[webhook] inbound …` | Accepted inbound after ingest |
| `[webhook] duplicate …` | Dedupe or duplicate message row |
| `[highlevel] GET /conversations/.../messages` | One-time backfill (should be rare per conv) |
| `[ingest] getContact failed` / `backfill failed` | Non-fatal; retried on later turns where applicable |
| `[context] run=… window=[…]` | Message ids fed to the model for this run |
| `[run] id=… status=…` | Turn finished |
| `[harness] llm failed` / `reply skipped` | Failed run; check `agent_runs.error_code` in inbox |

---

## 6. Behaviors and limits (by design)

- **Webhook replay** — One claim → one ingest → one turn (under normal operation).
- **Double-text** — Both customer rows in `messages`; first run often `aborted`; second run sees both in the window.
- **Staff replies in HighLevel UI** — Not ingested; agent cannot see them on the next turn.
- **Observability** — No assembled prompt, token breakdown, or latency in the database until Phase 4 (Langfuse). Use server logs and inbox run status meanwhile.
- **Process restart mid-turn** — Run may stay `pending`; inbox shows **interrupted** until Phase 7 startup sweep.

---

## 7. Quick manual check

1. New visitor via contact form → one backfill GET, `contact_name` / `contact_email` on conversation after turn.
2. Second message in same conversation → no backfill GET; `[context]` window grows.
3. Open `/inbox` → thread matches widget; agent messages show run status.
4. Optional: replay same webhook body twice → second response `duplicate`.