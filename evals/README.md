# Retrieval evaluation suite

`npm run eval:retrieval` drives the real production webhook route of YOUR running server and scores the agent's
retrieval behavior on the same dataset for all three LLM providers. Evaluators know nothing about Langfuse, the DB or
the app; Langfuse publishing is optional.

## Before the first run

1. Stop `npm run dev`. Build and start production on the port your ngrok tunnel forwards to:
   `npm run build && npm run start` (the `evals/` folder is excluded from the Next type-check).
2. `npm run kb:ingest` so the vector DB matches `knowledge-base/` (preflight verifies this).
3. For Langfuse runs: `npm run langfuse:up`, and the `LANGFUSE_*` vars must be set for the server too.
4. `npm run eval:retrieval -- --setup` creates/finds the single sandbox contact and its Live_Chat conversation
   (cached in the gitignored `evals/.eval-state.json`).
5. HighLevel's "Add an inbound message" API requires a Conversation Provider: set
   `EVAL_HIGHLEVEL_CONVERSATION_PROVIDER_ID` and the `conversations/message.write` scope. If that is not possible, use
   `EVAL_INBOUND_MODE=direct` (posts the same payload to `EVAL_SERVER_URL`, default `http://localhost:3000`; the server
   must run with `SKIP_WEBHOOK_VERIFY=true`).

The preflight sends a warm-up message and fails with a specific message if the webhook never reaches your server.
Do not use the chat widget or the config dashboard during a run: the eval temporarily switches the stored provider and
model and restores them afterwards.

## Commands

```
npm run eval:retrieval                          # all cases, all providers, judge on
npm run eval:retrieval -- --providers openai --cases kb-,chitchat- --no-judge
npm run eval:retrieval -- --langfuse            # also publish dataset runs + scores
npm run eval:retrieval -- --repeats 3           # run every case 3 times per provider (default 1)
npm run eval:retrieval:validate                 # dataset vs knowledge-base/ (no DB or network)
npm run eval:retrieval:selfcheck                # evaluator unit checks (no DB or network)
```

What each command is for:

- `eval:retrieval`: the actual eval. Needs the running production server, ngrok and LLM calls. Always writes
  `results.json`, `report.md` and `report.html`.
- `eval:retrieval:validate`: offline. Checks every `evidence` string in `cases.jsonl` really appears in the
  `knowledge-base/` file it cites. Run after editing cases or KB docs.
- `eval:retrieval:selfcheck`: offline. Unit-tests the evaluators (trigger, ranking, groundedness, abstention) with fake
  turns. Run after editing anything in `retrieval/evaluators/`.

Output: `evals/results/<timestamp>-<sha>/{results.json,report.md,report.html}` and `evals/results/latest`.

## Layout

- `retrieval/dataset/` cases (`cases.jsonl`), zod schema, loader + hash, KB reference validator
- `core/` shared types, metrics, aggregation (reusable for booking and other skill evals)
- `retrieval/evaluators/` pure evaluators: trigger, ranking, groundedness, abstention, expected tool
- `retrieval/runner/` HighLevel inbound, DB isolation, config switch, capture, preflight, judge
- `retrieval/report/` JSON, Markdown, HTML, failure analysis
- `retrieval/integrations/langfuse.ts` optional publisher

## Definitions worth knowing

- Latency: `webhook_events.created_at` -> agent reply `messages.created_at` (server-side, excludes the inbound call).
- Precision@K divides by the number of distinct docs retrieved (capped at K), because nearly every question has a
  single relevant doc and a fixed K would cap the metric at 1/K.
- "Vector store never called" on negative cases = no `search_knowledge_base` call in the stored tool parts AND no
  `idx_scan` increase on the HNSW index (Postgres stats flush lazily, so the tool-call signal is the reliable one).
- Infra errors (provider, CRM, timeouts, missing webhook) are excluded from quality metrics and listed separately.
