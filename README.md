# HighLevel Convo Agent — Multi-Provider LLM Streaming (iteration 3)

Custom **Live Chat** UI at `/chat` sends inbound messages through the HighLevel Conversations API, receives them back via
**InboundMessage** webhooks, streams tokens live over **SSE** from the active OpenRouter model configured in `/config`, and
persists completed agent replies back to HighLevel.

## Setup

```bash
npm install
cp .env.example .env.local
# Fill HIGHLEVEL_* variables and OPENROUTER_API_KEY (get a key at https://openrouter.ai)
npm run dev
```

Expose the app publicly so HighLevel can reach the webhook (ngrok, Cloudflare Tunnel, etc.).

## Agent Harness Config Dashboard (`/config`)

Open [http://localhost:3000/config](http://localhost:3000/config) to select:

- **OpenRouter gateway:** A single `OPENROUTER_API_KEY` in `.env.local` routes all model families. The dashboard shows whether
  the key is set (never the secret value).
- **Model family & OpenRouter slug:** Choose OpenAI, Anthropic, or Google Gemini presets (e.g. `openai/gpt-4.1-mini`,
  `anthropic/claude-sonnet-4.5`, `google/gemini-2.5-flash`).
- **System instructions & temperature:** Applied on the next `InboundMessage` webhook turn. If OpenRouter errors out, a
  structured alert streams to `/chat` while keeping the HighLevel CRM transcript clean.

## HighLevel Marketplace setup

Everything here is configured at [marketplace.gohighlevel.com](https://marketplace.gohighlevel.com) → **My Apps** → your app.

### 1. Create the app

1. Create a Marketplace app (a private/draft app is fine for development).
2. Set the target user to **Sub-account** (the code requests a Location token).

### 2. Auth (Advanced Settings → Auth)

**Redirect URL.** Add the OAuth callback and keep it identical to `HIGHLEVEL_REDIRECT_URI` in `.env.local` (exact match):

| Environment | Value |
| --- | --- |
| Tunnel (what this repo uses) | `https://YOUR-TUNNEL/api/oauth/callback` |
| Localhost, if HighLevel accepts it | `http://localhost:3000/api/oauth/callback` |

**Scopes.** Add all of these:

| Scope | Why |
| --- | --- |
| `conversations/message.write` | Add inbound messages and send agent replies |
| `conversations/message.readonly` | Subscribe to the InboundMessage webhook |
| `conversations.readonly` | Look up the conversation and load history in the UI |
| `contacts.readonly`, `contacts.write` | Start form → contact upsert |
| `oauth.write` | Agency installs return an agency (Company) token; this exchanges it for a sub-account token via `POST /oauth/locationToken` |

**Client keys.** Create a Client Key and copy the Client ID and Client Secret into `.env.local` as `HIGHLEVEL_CLIENT_ID` and `HIGHLEVEL_CLIENT_SECRET`. The secret is shown only once.

Whenever you change scopes you must **reinstall** the app (step 5) for them to take effect.

### 3. Webhook (Advanced Settings → Webhooks)

1. Set the webhook URL to `https://YOUR-TUNNEL/api/webhooks/highlevel`.
2. Toggle **InboundMessage** on.

HighLevel signs each delivery with `X-GHL-Signature`; see [Webhook signatures](#webhook-signatures).

### 4. Environment variables

| Variable | Value |
| --- | --- |
| `HIGHLEVEL_CLIENT_ID` / `HIGHLEVEL_CLIENT_SECRET` | From the Auth section above |
| `HIGHLEVEL_REDIRECT_URI` | Same string as the registered redirect URL |
| `HIGHLEVEL_LOCATION_ID` | Your sub-account id. It appears as `locationId` in webhook payloads. |
| `OPENROUTER_API_KEY` | API key from [openrouter.ai](https://openrouter.ai) |

### 5. Install / authorize the app

1. In Advanced Settings → Auth, click **Show** next to the **Install Link** and copy it.
2. Open it in your browser and choose the sub-account.
3. HighLevel redirects to `/api/oauth/callback?code=...`. The terminal prints
   `[oauth] authorization SUCCEEDED for agency (company) ...` (or `location ...`).
4. On the first API call with an agency token, the terminal also prints
   `[oauth] obtained location token for <locationId> from agency token ...`.

> **Tokens and harness config are in memory.** Restarting `npm run dev` (including when Next.js restarts after editing
> `next.config.ts` or `.env.local`) resets them. If `/chat` returns
> `no valid OAuth token for location ... install the app first`, run the Install Link again.

### 6. Do not load the chat widget

This flow does not use the HighLevel embedded Live Chat widget. Do not add `widgets.leadconnectorhq.com` to pages you test with.

## Try the live streaming loop

1. Configure your preferred OpenRouter model at [http://localhost:3000/config](http://localhost:3000/config).
2. Open [http://localhost:3000/chat](http://localhost:3000/chat) and submit name + email (upserts a contact).
3. Send a message. HighLevel fires `InboundMessage`, the webhook immediately returns `200 OK`, and Next.js `after()` streams
   `agent.delta` chunks to `/chat` over SSE before writing the completed reply via `POST /conversations/messages`.
4. Refresh `/chat` — persisted history reloads from HighLevel via `GET /api/chat/messages`.

## API routes

| Route | Purpose |
| --- | --- |
| `GET /api/agent/config` | Read active model config and OpenRouter key status |
| `PUT /api/agent/config` | Update model family, OpenRouter slug, system prompt, and temperature |
| `POST /api/chat/session` | Upsert contact → `{ contactId }` |
| `POST /api/chat/messages` | Add inbound Live_Chat message |
| `GET /api/chat/messages?contactId=` | History from HighLevel |
| `GET /api/chat/stream?contactId=` | SSE for user echo, live LLM deltas, completion, and error events |
| `POST /api/webhooks/highlevel` | InboundMessage → dedupe + `after()` LLM stream + HighLevel reply |

## Webhook signatures

Verified with Ed25519 (`X-GHL-Signature`) using the public key in `src/lib/verify.ts`.
For local-only curl tests, `SKIP_WEBHOOK_VERIFY=true` (do not use with real HighLevel traffic).

## Limitations (this iteration)

- No DB yet; OAuth tokens, webhook dedupe keys, conversation window cache (K=20), and `/config` settings live in server memory
  (lost on restart or multi-instance deploy).
- Tool traces and rolling summary compaction are not implemented yet (see [`builders-log/2026-11-29-01.md`](builders-log/2026-11-29-01.md)).

## Context cache probe

With `SKIP_WEBHOOK_VERIFY=true` and a running dev server, sequential webhooks can be fired via
`node scripts/context-probe.mjs --location $HIGHLEVEL_LOCATION_ID --contact CONTACT --conversation CONV`. Count
`[highlevel] GET /conversations/` in the server log: one cold fetch per conversation, then `[context] source=cache-hit` only.

## Stack

TypeScript, Next.js 15, Vercel AI SDK Core (`ai`), `@openrouter/ai-sdk-provider`, Tailwind CSS v4, shadcn/ui, Zod +
react-hook-form (see `.cursor/rules/stack.mdc`).

## Builders log

Each build iteration is recorded in [`builders-log/`](builders-log), one file per iteration named
`YYYY-MM-DD-NN.md` (`NN` is the nth entry for that date).