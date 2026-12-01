# HighLevel Convo Agent

**Open Road Dealership** storefront at `/` embeds the HighLevel Live Chat widget. **InboundMessage** webhooks trigger an
OpenRouter-backed agent reply delivered with `POST /conversations/messages`. OAuth tokens, webhook dedupe, conversations, and harness
config persist in local **Postgres** (`docker-compose` + `pgvector`). Traces and prompts live in optional **local Langfuse**.

## Run the agent end to end

Use a HighLevel **sandbox sub-account** (location) for install, webhooks, and chat.

**Prerequisites:** Docker, Node.js, a HighLevel agency account with a sandbox sub-account, an [OpenRouter](https://openrouter.ai) API key, and a public tunnel (ngrok, Cloudflare Tunnel, etc.) so HighLevel can reach your app.

```bash
npm install
cp .env.example .env.local
# Fill variables (see Environment variables below)
npm run dev   # Docker: Postgres up, migrations, Next.js on :3000
```

1. Copy [.env.example](.env.example) to `.env.local` and fill the **Required** variables in [Environment variables](#environment-variables).
2. Start **Docker**, then `npm run dev`.
3. Expose port **3000** with your tunnel. Configure the Marketplace app (below): **Redirect URL**, **InboundMessage** webhook, then **Install** on the sandbox location.
4. Open the app **Install Link**, pick the sandbox sub-account, and authorize (tokens land in `oauth_tokens`).
5. Run `npm run kb:ingest`.
6. Open [http://localhost:3000/](http://localhost:3000/), chat from the widget, and confirm the reply in HighLevel and on [`/developers/inbox`](http://localhost:3000/developers/inbox).

### HighLevel Marketplace app setup

[marketplace.gohighlevel.com](https://marketplace.gohighlevel.com) → **My Apps** → your app (create one if needed).

Optional per sandbox location: contact custom field **Langfuse Session URL** (type URL, key `contact.langfuse_session_url`) if you use session URL sync on contacts.

#### Auth

Register **Redirect URL** exactly as `HIGHLEVEL_REDIRECT_URI` (e.g. `https://YOUR-TUNNEL/api/oauth/callback`).

**Scopes** (reinstall the app on the location after you change scopes):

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

#### Webhook and install

- Webhook URL: `https://YOUR-TUNNEL/api/webhooks/highlevel`, event **InboundMessage** enabled.
- **Install Link** → choose sandbox sub-account → OAuth completes into the app database.

### Environment variables

Copy from [.env.example](.env.example). Set each value using the **Where to get it** column.

| Variable | Required | Where to get it |
| --- | --- | --- |
| `HIGHLEVEL_CLIENT_ID` | Yes | Marketplace app → **Advanced Settings** → **Auth** → **Client Keys** |
| `HIGHLEVEL_CLIENT_SECRET` | Yes | Same screen (shown once; regenerate if lost) |
| `HIGHLEVEL_REDIRECT_URI` | Yes | Your callback URL, e.g. `https://YOUR-TUNNEL/api/oauth/callback`; must match a **Redirect URL** on the app |
| `HIGHLEVEL_LOCATION_ID` | Yes | Sandbox sub-account id from the location URL (`/v2/location/<id>/...`) or **Settings** → **Business Profile** |
| `OPENROUTER_API_KEY` | Yes | [openrouter.ai/keys](https://openrouter.ai/keys) |
| `DATABASE_URL` | Yes | Default in `.env.example` matches [docker-compose.yml](docker-compose.yml); no change for local dev |
| `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID` | Yes | Sub-account **Sites** → **Chat Widget** → **Get Code** → `data-widget-id` in the embed snippet |
| `SKIP_WEBHOOK_VERIFY` | No | Default `false`; only `true` for local synthetic webhook POSTs (not real HighLevel traffic) |
| `DEBUG_LOGS` | No | Set `true` for verbose server logs |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL` | No | Local dev: values in `.env.example` after `npm run langfuse:up` |
| `NEXT_PUBLIC_LANGFUSE_BASE_URL`, `NEXT_PUBLIC_LANGFUSE_PROJECT_ID` | No | Same; used for inbox trace links |

Eval-only variables are listed under [Evaluation](#evaluation).

## Documentation

| Doc | Contents |
| --- | --- |
| [docs/team-of-one.md](docs/team-of-one.md) | Ownership across Product, Design, Engineering, and QA |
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

## Webhook signatures and dedupe test

Signatures use HighLevel public keys in `src/lib/verify.ts`. `SKIP_WEBHOOK_VERIFY=true` only for local synthetic POSTs.

With dev server running and verify skipped, POST the same body twice to `/api/webhooks/highlevel` → second response `{"duplicate":true}`.

## Evaluation

```bash
npm run eval:all
```

Prerequisites: production build on the tunnel port (`npm run build && npm run start`), `npm run eval:retrieval -- --setup`, no widget or config UI during the run. Details: [docs/qa.md](docs/qa.md) and [evals/README.md](evals/README.md).

### Eval environment variables

Add these to `.env.local` when running suites (see [evals/README.md](evals/README.md)).

| Variable | When needed | Where to get it |
| --- | --- | --- |
| `EVAL_BOOKING_EMPTY_CALENDAR_ID` | **Required** for `eval:booking` | Sandbox: create a calendar with **no** availability; id from Calendars → calendar settings or URL |
| `EVAL_BOOKING_RIVAL_CONTACT_ID` | **Required** for `eval:booking` | Second sandbox contact (name + email) for slot-taking cases; id from contact URL (`/contacts/detail/<id>`) |
| `EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID` | If HighLevel inbound API requires `conversationProviderId` | Conversation Provider id tied to your Marketplace app (see app conversation / provider settings); needs `conversations/message.write` |
| `EVAL_HIGHLEVEL_CONTACT_ID`, `EVAL_HIGHLEVEL_CONVERSATION_ID` | Optional | Usually from `npm run eval:retrieval -- --setup` (cached in `evals/.eval-state.json`); set only to reuse an existing eval contact |
| `EVAL_INBOUND_MODE` | Optional | Default `highlevel`; use `direct` + `SKIP_WEBHOOK_VERIFY=true` on server if inbound API is unavailable |
| `EVAL_SERVER_URL` | Optional | Default `http://localhost:3000` (direct mode only) |
| `EVAL_JUDGE_MODEL` | Optional | OpenRouter model id for LLM judge (default in eval runner) |
| `EVAL_JUDGE_CONCURRENCY` | Optional | Default `6` |
| `EVAL_HANDOVER_JUDGE_CALIBRATION_OK` | Optional | Set `1` after `eval:handover:judge-calibrate` passes |
| `EVAL_BOOKING_JUDGE_CALIBRATION_OK` | Optional | Set `1` after `eval:booking:judge-calibrate` passes |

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

## Team of One: Ownership & Execution

I approached this assignment as an end-to-end owner across Product, Design, Engineering, and QA—not as independent phases handed off to others.

| Area | Ownership |
| --- | --- |
| **Product** | Scoped Open Road Dealership, core jobs (RAG, capture, booking, handover), abstention rules, and v1 boundaries around the real widget harness. |
| **Design** | Storefront + widget CTAs, operator inbox-first UX, conversation flows, failure/handover behavior; Langfuse for deep inspection instead of a custom trace UI. |
| **Engineering** | Harness, Postgres message store, OpenRouter tool loop, skills/KB, CRM/calendar integrations, and local Langfuse. |
| **QA** | Production-path eval suites (retrieval, handover, booking), deterministic gates, traces for RCA, and `npm run eval:all` for regression comparison. |

Multi-hat trade-offs, evidence, and honest gaps: [docs/team-of-one.md](docs/team-of-one.md).