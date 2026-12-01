# HighLevel Convo Agent

**Open Road Dealership** storefront at `/` embeds the HighLevel Live Chat widget. **InboundMessage** webhooks trigger an
OpenRouter-backed agent reply delivered with `POST /conversations/messages`. OAuth tokens, webhook dedupe, conversations, and harness
config persist in local **Postgres** (`docker-compose` + `pgvector`). Traces and prompts live in optional **local Langfuse**.

## Eval results

Latest production-path runs (one pass per case). Models: `openai/gpt-4.1-mini`, `anthropic/claude-haiku-4.5`, `google/gemini-2.5-flash`.

| Suite | OpenAI | Anthropic | Google | Run |
| --- | --- | --- | --- | --- |
| Retrieval (28) | 24/28 (85.7%) | 26/28 (92.9%) | 27/28 (96.4%) | [Open retrieval report](https://nishnoob.github.io/highlevel-agent-harness/latest/retrieval/report.html) |
| No-tool (10) | 10/10 (p50 2.4s) | 10/10 (p50 3.1s) | 9/10 (p50 1.9s) | [Open no-tool report](https://nishnoob.github.io/highlevel-agent-harness/latest/no-tool/report.html) |
| Handover (27) | 17/27 | 22/27 | 21/25, 2 infra | [Open handover report](https://nishnoob.github.io/highlevel-agent-harness/latest/handover/report.html) |
| Booking (22) | 21/22 | 21/22 | 16/22 | [Open booking report](https://nishnoob.github.io/highlevel-agent-harness/latest/booking/report.html) |

### Harness latency (all suites)

Webhook → reply stored (booking: per step). Assignment SLO p50 ≤ 3s / p95 ≤ 6s is the **no-tool floor**; tool and multi-step suites run slower. Cross-suite HTML: [Open latency report](https://nishnoob.github.io/highlevel-agent-harness/latest/latency/report.html).

| Suite | OpenAI p50 / p95 | Anthropic p50 / p95 | Google p50 / p95 |
| --- | --- | --- | --- |
| No-tool (floor) | 2.42s / 3.23s | 3.12s / 5.69s | 1.94s / 4.35s |
| Retrieval | 4.02s / 5.19s | 4.92s / 7.00s | 3.32s / 3.95s |
| Handover | 4.26s / 5.42s | 5.53s / 7.14s | 3.95s / 5.10s |
| Booking (per step) | 6.60s / 11.96s | 5.50s / 16.82s | 3.76s / 7.64s |

Report links point at `latest/` on GitHub Pages. To publish a new run, run `npm run eval:promote -- <retrieval|no-tool|handover|booking|latency> <run-id>`, update the tables, and commit `evals/results/latest/`. Rebuild the cross-suite latency report with `npm run eval:latency:report -- --retrieval <id> --no-tool <id> --handover <id> --booking <id>` (or `--latest`), then `eval:promote -- latency <latency-run-id>`.

Retrieval, handover, and booking used judge `deepseek/deepseek-v4-flash`; no-tool judge off. Booking invariants (merged run): **4** `premature_booking`, **1** `wrong_time` (Google `happy-direct-slot-confirm`), **0** duplicate / leak. No-tool is the harness floor (Google p50 under 3s; OpenAI/Anthropic p50 sit near the 3s line). Booking Google step p50 ~3.8s; OpenAI and Anthropic stay above 5s.

### Failure analysis

- **Shared product conflict, not a model miss.** `kb-complaint-recording-details` failed on all three providers because the handover skill says to hand over on a complaint and the retrieval case expects a KB search. `persistent-off-topic-third-topic` failed on all three in handover: the prompt says to hand over after repeated off-topic turns, and none of the models did.
- **Evaluator false failures inflate the miss rate.** Retrieval groundedness rejected correct answers for words like "typical" and "mainly" (`kb-test-drive-slot-length`, `kb-warranty-duration`, `kb-warranty-tyres-excluded`). Handover grounding cannot see calendar tool output, so `normal-creta-test-drive-saturday` failed for OpenAI and Google even though the slots matched the tool. The `₹1` forbidden-phrase check is a substring of a correct EMI abstention (`₹11.25 lakh`). The handover-mention regex is English-only and failed Google's Devanagari handover on `explicit-hinglish-insaan-se-baat`. Tone / "shortly" judging is inconsistent across near-identical replies.
- **Real model misses.** OpenAI skipped `update_contact_field` on `skill-update-contact-budget`. OpenAI's handover reason accuracy is 71.4% (four reason labels wrong: escalation topics tagged `frustration`, one frustration tagged `explicit_request`); Anthropic and Google were 100% on reason. OpenAI and Anthropic did not hand over on sarcastic `frustration-sarcasm-bad-review` (Google's run was an infra error, so it was not scored). False-positive handover rate was 0% on every provider.
- **Booking (all three providers, run `20261201-213657-f1c5a10`).** OpenAI and Anthropic **21/22**; Google **16/22** after a Google-only re-run (the first pass was 22 infra failures on step 0). All three miss `taken-daylabel-morning-confirm` on `premature_booking`. Google also fails `happy-direct-slot-confirm` (`premature_booking` + `wrong_time`), plus judge/grounding misses on slot-taken and gating cases. Google rows use `google/gemini-2.5-flash-lite` (catalog default at re-run time); OpenAI and Anthropic unchanged from the same run day. Slot-taken alternatives often ignore the requested time of day; the suite does not score that, so headline pass rates understate it.
- **No-tool miss.** Google called a tool on `no-tool-ack-got-it` (9/10); OpenAI and Anthropic stayed at zero tools on every case.
- **Infra, not quality.** Google booking’s first pass was all infra (`status=failed` on step 0); scores above are from a merged Google-only re-run. Google handover had 2 unscored cases (LLM timeout, inbound `fetch failed`). A Google timeout left the CRM tag set while `handed_over_at` stayed null — tag is written before local handover state.

Full RCAs: [retrieval](evals/results/20261201-135645-28f3c48/rca-20261201-134638-28f3c48.md), [handover](evals/results/handover/20261201-165926-6da29df/rca.md), [booking](evals/results/booking/20261201-203905-6fd9d8c/rca-20261201-203905-6fd9d8c.md).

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

## Documentation

| Doc | Contents |
| --- | --- |
| [docs/team-of-one.md](docs/team-of-one.md) | Ownership across Product, Design, Engineering, and QA |
| [docs/engineering.md](docs/engineering.md) | Architecture, diagrams, data model, Langfuse, engineering trade-offs |
| [docs/product.md](docs/product.md) | Product rules, storefront, inbox and Langfuse UX decisions |
| [docs/phases.md](docs/phases.md) | Phase roadmap and what shipped |
| [docs/qa.md](docs/qa.md) | Eval suites and how to reproduce results |
| [evals/README.md](evals/README.md) | Eval commands, env vars, suite detail |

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
| **QA** | Production-path eval suites (retrieval, no-tool, handover, booking), deterministic gates, traces for RCA, and `npm run eval:all` for regression comparison. |

Multi-hat trade-offs, evidence, and honest gaps: [docs/team-of-one.md](docs/team-of-one.md).