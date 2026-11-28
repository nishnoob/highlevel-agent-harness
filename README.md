# HighLevel Marketplace webhook → static Live Chat reply

Live Chat widget message → `POST /api/webhooks/highlevel` → logged in the terminal → static reply sent through the
HighLevel Conversations API (`POST /conversations/messages`, `type: "Live_Chat"`) using the Marketplace OAuth access token.

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in HIGHLEVEL_CLIENT_ID / HIGHLEVEL_CLIENT_SECRET
npm run dev
```

In a second terminal, expose the app publicly (HighLevel must be able to reach the webhook):

```bash
ngrok http 3000
# or: cloudflared tunnel --url http://localhost:3000
```

## Live Chat widget (test sub-account)

1. In the sub-account: **Sites → Chat Widget → + New**.
2. Choose **Live chat** as the chat type (this routes website messages into Conversations).
3. Save the widget and use **Preview** or embed the script on a page to send test messages.

## URLs to configure in the Marketplace app (https://marketplace.gohighlevel.com → My Apps → your app)

| What | URL | Where |
| --- | --- | --- |
| OAuth redirect URL | `http://localhost:3000/api/oauth/callback` | Advanced Settings → **Auth** → Redirect URL → *Add* |
| Webhook URL | `https://YOUR-TUNNEL-DOMAIN/api/webhooks/highlevel` | Advanced Settings → **Webhooks** → URL box, then toggle **InboundMessage** on |

Also in **Auth**:

- Add scope `conversations/message.write` (required to send replies).
- Add scope `conversations/message.readonly` (required to subscribe to **InboundMessage** webhooks).
- Add scope `oauth.write`. Installing from an agency login returns an agency (Company) token, and this scope lets
  the app exchange it for a sub-account token via `POST /oauth/locationToken`.
- Create a Client Key and copy the Client ID / Secret into `.env.local` (the secret is shown only once).
- Target user should be **Sub-account** (the code requests a Location token).

If the redirect URL is not accepted for `localhost`, put the tunnel URL there instead
(`https://YOUR-TUNNEL-DOMAIN/api/oauth/callback`) and set `HIGHLEVEL_REDIRECT_URI` to the same value.
It must match exactly.

## Authorize the app (once per server start)

1. Copy the **Install Link** from Advanced Settings → Auth (click *Show*).
2. Open it in your browser, choose the sub-account. HighLevel redirects to `/api/oauth/callback?code=...`.
3. The terminal prints `[oauth] authorization SUCCEEDED for location <id>`.
4. Send a message from the Live Chat widget. The terminal prints the full webhook payload, `[webhook] message: ...`, then
   `[reply] result: {"status":200,...}`.

## Webhook signature verification

HighLevel signs the raw body with an Ed25519 key and sends it in the `X-GHL-Signature` header
(see the [Webhook Integration Guide](https://marketplace.gohighlevel.com/docs/webhook/WebhookIntegrationGuide/index.html)).
Verification uses HighLevel's **public** key, which is hard-coded in `src/lib/verify.ts`, so there is no webhook
secret. The legacy `X-WH-Signature` (RSA) header was deprecated on 2026-09-01 and is not supported.

For local curl tests only, `SKIP_WEBHOOK_VERIFY=true` skips verification (a warning is logged on each request).
Do **not** set this when testing against real HighLevel traffic.

## After the first Live Chat webhook

The handler logs the full JSON payload. Check `messageType` and `messageTypeString` in that log; you can tighten
`isLiveChatInbound` in `src/app/api/webhooks/highlevel/route.ts` to match the exact value HighLevel sends.

If `POST /conversations/messages` returns 4xx, try changing the `Version` header in `src/lib/highlevel.ts` from
`v3` to `2021-04-15` (some integrations document that value for the same endpoint).

## Limitations (intentional for this version)

- **Tokens are in memory.** Restarting the server (or editing env vars) loses them and you must reinstall the app
  (steps above) to get new ones.
- **Access tokens expire** (~24 h). A refresh token is stored but **not used**; a persistent deployment needs
  refresh-token handling plus a real store.
- Inbound messages on Live Chat, SMS, Email, WhatsApp, FB and IG get a static reply sent on the same channel via
  `POST /conversations/messages` (HighLevel adds it to the contact's existing conversation). Other channels return
  HTTP 200 with `ignored`. Contact updates (Contacts API) are not implemented yet.
- **Live Chat vs Web Chat naming** and **widget delivery** of API-sent `Live_Chat` replies are not fully documented by
  HighLevel; confirm the reply appears in the widget after your first test.
- No duplicate-webhook (`webhookId`) protection.