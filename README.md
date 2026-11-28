# HighLevel Convo Agent — custom chat UI (iteration 1)

Custom **Live Chat** UI at `/chat` sends inbound messages through the Conversations API, HighLevel echoes them as
**InboundMessage** webhooks, and the existing handler sends a **static reply** and streams both sides to the browser over **SSE**.
No database; `contactId` is stored in `localStorage` for convenience only.

## Setup

```bash
npm install
cp .env.example .env.local
# Fill HIGHLEVEL_CLIENT_ID, HIGHLEVEL_CLIENT_SECRET, HIGHLEVEL_LOCATION_ID, HIGHLEVEL_REDIRECT_URI
npm run dev
```

Expose the app publicly so HighLevel can reach the webhook (ngrok, Cloudflare Tunnel, etc.).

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

### 5. Install / authorize the app

1. In Advanced Settings → Auth, click **Show** next to the **Install Link** and copy it.
2. Open it in your browser and choose the sub-account.
3. HighLevel redirects to `/api/oauth/callback?code=...`. The terminal prints
   `[oauth] authorization SUCCEEDED for agency (company) ...` (or `location ...`).
4. On the first API call with an agency token, the terminal also prints
   `[oauth] obtained location token for <locationId> from agency token ...`.

> **Tokens are in memory.** Restarting `npm run dev` (including when Next.js restarts after editing `next.config.ts` or
> `.env.local`) wipes them. If `/chat` returns
> `no valid OAuth token for location ... install the app first`, run the Install Link again.

### 6. Do not load the chat widget

This flow does not use the HighLevel embedded Live Chat widget. Do not add `widgets.leadconnectorhq.com` to pages you test with.

## Try the echo loop

1. Open [http://localhost:3000/chat](http://localhost:3000/chat).
2. Submit name + email (upserts a contact).
3. Send a message. The terminal should show the **InboundMessage** payload, `echo fields …`, then `[reply] result: {"status":201,...}`.
4. The static agent reply should appear in the UI via SSE (no polling).
5. Refresh the page — history loads from HighLevel via `GET /api/chat/messages`.

## API routes

| Route | Purpose |
| --- | --- |
| `POST /api/chat/session` | Upsert contact → `{ contactId }` |
| `POST /api/chat/messages` | Add inbound Live_Chat message |
| `GET /api/chat/messages?contactId=` | History from HighLevel |
| `GET /api/chat/stream?contactId=` | SSE for echo + reply events |
| `POST /api/webhooks/highlevel` | InboundMessage → static reply + hub publish |

## Webhook signatures

Verified with Ed25519 (`X-GHL-Signature`) using the public key in `src/lib/verify.ts`.
For local-only curl tests, `SKIP_WEBHOOK_VERIFY=true` (do not use with real HighLevel traffic).

## Limitations (this iteration)

- No DB, sessions, or OTP; identity is `localStorage` only.
- No token refresh; reinstall after restart.
- Agent reply is a fixed string; streaming tokens from an LLM comes later.
- No `webhookId` deduplication yet.

## Stack

TypeScript, Next.js 15, Tailwind CSS v4, shadcn/ui, Zod + react-hook-form (see `.cursor/rules/stack.mdc`).

## Builders log

Each build iteration is recorded in [`builders-log/`](builders-log), one file per iteration named
`YYYY-MM-DD-NN.md` (`NN` is the nth entry for that date).