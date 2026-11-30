# HighLevel Convo Agent — Embedded Widget + Agent Harness (Phase 1)

**Open Road Dealership** storefront at `/` embeds the HighLevel Live Chat widget. **InboundMessage** webhooks trigger an
OpenRouter-backed agent reply delivered with `POST /conversations/messages`. OAuth tokens, webhook dedupe, and harness config
persist in local **Postgres** (`docker-compose` + `pgvector`).

## Setup

```bash
npm install
cp .env.example .env.local
# Fill HIGHLEVEL_*, OPENROUTER_API_KEY, DATABASE_URL, NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID
npm run dev   # starts Postgres (Docker must be running), migrates, then starts Next.js
```

Expose the app publicly so HighLevel can reach the webhook (ngrok, Cloudflare Tunnel, etc.).

## Local database

Schema is defined in `src/lib/db/schema.ts` (Drizzle ORM). Migrations are generated into `drizzle/` by drizzle-kit.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts Postgres (`db:up`), applies migrations (`db:migrate`), then starts Next.js |
| `npm run db:up` / `npm run db:down` | Start / stop the Postgres container |
| `npm run db:generate` | Generate a migration after editing `schema.ts` |
| `npm run db:migrate` | Apply pending migrations from `drizzle/` |
| `npm run db:studio` | Open Drizzle Studio, a browser UI for the database |
| `npm run kb:ingest` | Ingest `knowledge-base/**/*.md` into pgvector (re-run after doc edits) |
| `npm run kb:search -- "query"` | Print top chunk similarity scores (threshold tuning) |

Default URL: `postgresql://convo_agent:convo_agent@localhost:5432/convo_agent` (see `.env.example`).

## Storefront and widget

1. In HighLevel: **Sites → Chat Widget** — enable the contact form (name, email, phone), save/republish.
2. Copy the widget ID into `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID`.
3. Open [http://localhost:3000/](http://localhost:3000/) — browse inventory and use **Chat with us** or **Enquire about this car** to open the widget (or the corner bubble).

The custom `/chat` UI and SSE streaming were removed in Phase 1. For the inbox and agent configuration, go to
[`/developers`](http://localhost:3000/developers) (not linked from the public storefront).

## Control panel (`/developers`)

Open [`/developers`](http://localhost:3000/developers) — that path redirects to
the inbox. The control panel is **dark mode only**; the storefront stays light.

Sidebar: **Inbox**, **Knowledge base**, then **Agent config** → **Model & Prompt** and **Skills**. **Back to storefront** returns to `/`.

| Route | Purpose |
| --- | --- |
| [http://localhost:3000/developers/inbox](http://localhost:3000/developers/inbox) | Conversations, message thread, agent run status, Langfuse links |
| [http://localhost:3000/developers/knowledge-base](http://localhost:3000/developers/knowledge-base) | Ingested KB documents and chunks (read-only) |
| [http://localhost:3000/developers/config/model](http://localhost:3000/developers/config/model) | Model family, OpenRouter slug, system prompt, temperature (`agent_config` in Postgres) |
| [http://localhost:3000/developers/config/skills](http://localhost:3000/developers/config/skills) | Enable skills, per-skill tools and settings (`?skill=<id>` preselects a skill) |

`/developers/config` redirects to **Model & Prompt**. On the inbox, agent messages show a collapsed skill/tool summary above
the bubble; skill names link to that skill on the Skills page.

## HighLevel Marketplace setup

Configure at [marketplace.gohighlevel.com](https://marketplace.gohighlevel.com) → **My Apps** → your app.

Each sub-account needs a contact custom field **Langfuse Session URL** (type URL, key `contact.langfuse_session_url`) so staff can
open the conversation trace from the contact record. Create it manually in HighLevel settings; the app does not create it. Reviewers
need a login to the Langfuse project—session pages are not public and may contain customer content.

### Auth (Advanced Settings → Auth)

**Redirect URL** must match `HIGHLEVEL_REDIRECT_URI` exactly.

**Scopes** (reinstall after changes):

| Scope | Why |
| --- | --- |
| `conversations/message.write` | Send agent replies |
| `conversations/message.readonly` | InboundMessage webhook + message history |
| `conversations.readonly` | Conversation search when webhook omits `conversationId` |
| `contacts.readonly`, `contacts.write` | Widget contact form, handover tags and owner assignment |
| `users.readonly` | Default handover owner dropdown on Skills config (paste User ID if not installed) |
| `calendars.readonly` | List calendars and read free slots (appointment booking) |
| `calendars/events.readonly`, `calendars/events.write` | Read and create appointments |
| `locations/customFields.readonly` | Map budget and preferred time custom fields |
| `locations.readonly` | Optional legacy scope (business time is fixed to IST) |
| `oauth.write` | Agency → location token exchange |

### Webhook

URL: `https://YOUR-TUNNEL/api/webhooks/highlevel`, event **InboundMessage** on.

### Install / authorize

Open the **Install Link**, pick the sub-account. Tokens are written to `oauth_tokens` in Postgres. After `npm run dev` restarts,
you should **not** need to reinstall unless tokens are revoked.

### Environment variables

| Variable | Value |
| --- | --- |
| `HIGHLEVEL_CLIENT_ID` / `HIGHLEVEL_CLIENT_SECRET` | Marketplace client keys |
| `HIGHLEVEL_REDIRECT_URI` | Registered redirect URL |
| `HIGHLEVEL_LOCATION_ID` | Sub-account id |
| `OPENROUTER_API_KEY` | [openrouter.ai](https://openrouter.ai) |
| `DATABASE_URL` | Local Postgres connection string |
| `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID` | Chat widget id for `/` |
| `SKIP_WEBHOOK_VERIFY` | `false` in production; `true` only for local curl dedupe tests |

## Webhook signatures

Verified with HighLevel public keys in `src/lib/verify.ts`. Set `SKIP_WEBHOOK_VERIFY=true` only for synthetic local POSTs.

## Dedupe test (optional)

With the dev server running and `SKIP_WEBHOOK_VERIFY=true`, POST the same JSON body twice to `/api/webhooks/highlevel`. The
second response is `{"duplicate":true}` and `webhook_events` has one row for that `messageId`.

## Context probe (optional)

`node scripts/context-probe.mjs --location $HIGHLEVEL_LOCATION_ID --contact CONTACT --conversation CONV` — sequential webhook
POSTs; watch logs for cache hydrate vs cache-hit.

## Project phases

**Done:** Phase 1 — widget pivot, Postgres, OAuth and config persistence; Phase 2 — harness, tool loop, trace-backed context
(superseded).

**Current:** Phases 3–6 and Phase 5 KB/RAG — inbox, Langfuse, skills, `npm run kb:ingest`, and `/developers/knowledge-base`.

**Next:** Phase 7 hardening and follow-ups — see
`builders-log/highlevel-agent-harness-plan.md`.