# HighLevel Convo Agent

**Open Road Dealership** storefront at `/` embeds the HighLevel Live Chat widget. **InboundMessage** webhooks trigger an
OpenRouter-backed agent reply delivered with `POST /conversations/messages`. OAuth tokens, webhook dedupe, conversations, and harness
config persist in local **Postgres** (`docker-compose` + `pgvector`). Traces and prompts live in optional **local Langfuse**.

## Documentation

| Doc | Contents |
| --- | --- |
| [docs/engineering.md](docs/engineering.md) | Architecture, diagrams, data model, Langfuse, engineering trade-offs |
| [docs/product.md](docs/product.md) | Product rules, storefront, inbox and Langfuse UX decisions |
| [docs/phases.md](docs/phases.md) | Phase roadmap and what shipped |
| [docs/qa.md](docs/qa.md) | Eval suites and how to reproduce results |
| [evals/README.md](evals/README.md) | Eval commands, env vars, suite detail |

## Architecture (overview)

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

One turn: claim webhook → persist customer message → `after(runAgentTurn)` → optional backfill from HighLevel once per conversation →
query last 50 messages → LLM with enabled skills → send reply → `agent_runs` + Langfuse trace. Details, sequence diagram, and span list:
[docs/engineering.md](docs/engineering.md).

## Observability (Langfuse)

- Start stack: `npm run langfuse:up` (UI at [http://localhost:3100](http://localhost:3100); see `.env.example`).
- One trace per agent run (`agent.turn`), session = `conversationId`, id on `agent_runs.langfuse_trace_id`.
- [`/developers/inbox`](http://localhost:3000/developers/inbox): links to session, traces list, and per-reply trace.
- Optional: Langfuse **Session URL** on the HighLevel contact (`contact.langfuse_session_url`) — create the field manually per location.
- Tracing is off without `LANGFUSE_*` keys; export failures never block replies. Member login required for trace pages.

Full notes: [docs/engineering.md#observability-and-langfuse](docs/engineering.md#observability-and-langfuse).

## Setup

```bash
npm install
cp .env.example .env.local
# Fill HIGHLEVEL_*, OPENROUTER_API_KEY, DATABASE_URL, NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID
npm run dev   # starts Postgres (Docker must be running), migrates, then starts Next.js
```

Expose the app publicly so HighLevel can reach the webhook (ngrok, Cloudflare Tunnel, etc.).

## Run the agent end to end

Use a HighLevel **sandbox sub-account** (location) for install, webhooks, and chat:

1. Start **Docker**, `npm install`, copy `.env.example` to `.env.local`, and fill `HIGHLEVEL_CLIENT_ID`, `HIGHLEVEL_CLIENT_SECRET`, `HIGHLEVEL_REDIRECT_URI`, sandbox `HIGHLEVEL_LOCATION_ID`, `OPENROUTER_API_KEY`, `DATABASE_URL`, and `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID`.
2. Run `npm run dev`.
3. Expose port 3000 with a tunnel. Register **`https://YOUR-TUNNEL/api/oauth/callback`** as the Marketplace **Redirect URL** (must match `HIGHLEVEL_REDIRECT_URI`) and **`https://YOUR-TUNNEL/api/webhooks/highlevel`** for **InboundMessage**. See [HighLevel Marketplace setup](#highlevel-marketplace-setup).
4. Open the app **Install Link**, choose the sandbox sub-account, and authorize.
5. Run `npm run kb:ingest`.
6. Open [http://localhost:3000/](http://localhost:3000/), chat from the widget, confirm the reply in HighLevel and on [`/developers/inbox`](http://localhost:3000/developers/inbox).

## Local database and KB

| Command | Purpose |
| --- | --- |
| `npm run dev` | Postgres, migrations, Next.js |
| `npm run db:up` / `db:down` | Start / stop Postgres |
| `npm run db:migrate` | Apply migrations from `drizzle/` |
| `npm run db:studio` | Drizzle Studio |
| `npm run kb:ingest` | Ingest `knowledge-base/**/*.md` into pgvector |
| `npm run kb:search -- "query"` | Similarity scores (threshold tuning) |

Default `DATABASE_URL`: `postgresql://convo_agent:convo_agent@localhost:5432/convo_agent`.

## Storefront and control panel

**Storefront:** enable the widget contact form in HighLevel, set `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID`, open `/`. Inventory and chat CTAs use the embedded widget.

**Operators:** [`/developers`](http://localhost:3000/developers) — **Inbox**, **Knowledge base**, **Model & Prompt**, **Skills** (not linked from the public storefront). Agent messages show run status and tool summary; links open Langfuse when configured.

## HighLevel Marketplace setup

[marketplace.gohighlevel.com](https://marketplace.gohighlevel.com) → **My Apps** → your app.

Create contact custom field **Langfuse Session URL** (type URL, key `contact.langfuse_session_url`) in each sandbox location if you use session URL sync.

### Auth

**Redirect URL** must match `HIGHLEVEL_REDIRECT_URI` exactly (including `/api/oauth/callback`).

**Scopes** (reinstall after changes):

| Scope | Why |
| --- | --- |
| `conversations/message.write` | Send agent replies |
| `conversations/message.readonly` | InboundMessage webhook + history |
| `conversations.readonly` | Conversation search when webhook omits `conversationId` |
| `contacts.readonly`, `contacts.write` | Widget form, handover tags and owner |
| `users.readonly` | Handover owner on Skills config |
| `calendars.readonly`, `calendars/events.readonly`, `calendars/events.write` | Booking |
| `locations/customFields.readonly` | Budget / preferred time fields |
| `locations.readonly` | Optional legacy (business time is IST) |
| `oauth.write` | Agency → location token exchange |

### Webhook and install

- Webhook URL: `https://YOUR-TUNNEL/api/webhooks/highlevel`, event **InboundMessage** on.
- **Install Link** → sub-account → tokens in `oauth_tokens`.

### Environment variables

Copy from [.env.example](.env.example) (grouped there with comments).

| Group | Variables |
| --- | --- |
| **Required** | `HIGHLEVEL_CLIENT_ID`, `HIGHLEVEL_CLIENT_SECRET`, `HIGHLEVEL_REDIRECT_URI`, `HIGHLEVEL_LOCATION_ID`, `OPENROUTER_API_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID` |
| **Webhook / debug** | `SKIP_WEBHOOK_VERIFY` (default `false`), optional `DEBUG_LOGS` |
| **Langfuse** | `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL`, `NEXT_PUBLIC_LANGFUSE_BASE_URL`, `NEXT_PUBLIC_LANGFUSE_PROJECT_ID` |
| **Evals** | Optional `EVAL_*` and `EVAL_BOOKING_*` — see [evals/README.md](evals/README.md) |

## Webhook signatures and dedupe test

Signatures use HighLevel public keys in `src/lib/verify.ts`. `SKIP_WEBHOOK_VERIFY=true` only for local synthetic POSTs.

With dev server running and verify skipped, POST the same body twice to `/api/webhooks/highlevel` → second response `{"duplicate":true}`.

## Evaluation

```bash
npm run eval:all
```

Prerequisites: production build on the tunnel port, `eval:retrieval -- --setup`, no widget/config UI during the run. See [docs/qa.md](docs/qa.md) and [evals/README.md](evals/README.md).

## Phase roadmap

| Phase | Focus | Status |
| --- | --- | --- |
| 1 | Widget, Postgres, OAuth | Done |
| 2 | Harness + `turn_traces` | Superseded |
| 3 | Inbox, local messages | Done |
| 4 | Langfuse | Done |
| 5 | KB + RAG | Done |
| 6 | Skills, handover, session URL | Done |
| 7 | Hardening | Planned |

Narrative: [docs/phases.md](docs/phases.md). Living build notes: [builders-log/](builders-log/).

## Team of One

Single owner across product, design, engineering, and QA for this submission.

**Product** — Treated the brief as a **harness** exercise: real HighLevel widget, no custom chat UI. Chose the dealership domain and six assignment vehicles; knowledge-base content was **drafted and reviewed** (18 docs). Defined behavior: abstention on EMI/loans/refunds/exceptions, confirm-before-booking, handover on explicit request/frustration/out-of-scope. Used structured plan review before major builds. Deferred reschedule/cancel, resume-after-handover, and ingesting staff-only HighLevel replies.

**Design** — Single-page storefront with widget CTAs; operator surfaces at `/developers` (inbox as the day-to-day view, KB viewer, model and skills config). Chose **Langfuse** for deep trace inspection instead of maintaining a custom trace UI; inbox shows thread, run status, and links. See [docs/product.md](docs/product.md).

**Engineering** — Phased delivery with build logs per slice; shipped Drizzle migrations, webhook harness, multi-provider OpenRouter loop, skill registry, and local Langfuse. Documented real integration issues (dedupe, OAuth token scope caching, migration journal ordering, client/server split for config forms).

**QA** — Three sandbox eval suites on the production webhook path; deterministic checks before LLM judge; calibration gates for handover/booking judges; baseline run + RCA for retrieval failures; `eval:all` for reproduction. Gaps: no CI, booking suite is report-only (no fail-under), and not every live widget scenario is checked off in build logs. See [docs/qa.md](docs/qa.md).