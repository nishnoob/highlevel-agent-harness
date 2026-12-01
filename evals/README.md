# Evaluation suites

## Full run (all suites)

```bash
npm run eval:all
```

Runs **retrieval**, then **no-tool**, then **handover**, then **booking** in one go: every case, providers `openai`, `anthropic`, and `google`, **one pass** (no repeats). Stops on the first suite that fails preflight or exits with an infra error. The individual suite commands below are unchanged if you only need one area.

| Suite | Report directory |
| --- | --- |
| Retrieval | `evals/results/<timestamp>-<sha>/` |
| No-tool | `evals/results/no-tool/<timestamp>-<sha>/` |
| Harness latency (cross-suite) | `evals/results/latency/<timestamp>-<sha>/` |
| Handover | `evals/results/handover/<timestamp>-<sha>/` |
| Booking | `evals/results/booking/<timestamp>-<sha>/` |

Each quality-suite run writes `results.json`, `report.md`, and `report.html`. Build a **cross-suite latency** report from existing suite results with `npm run eval:latency:report`.

---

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

Output: `evals/results/<timestamp>-<sha>/{results.json,report.md,report.html}`.

## No-tool-call suite

`npm run eval:no-tool` runs single-turn cases that must complete with **zero tool calls** and a non-empty reply. It
measures the harness **latency floor** (one LLM generation + HighLevel send) on the same production webhook path as
retrieval. Reports lead with a **quickest turns** table and p50/p95 SLO cards (targets: 3s / 6s). No LLM judge.

```
npm run eval:no-tool -- --setup              # reuses the retrieval sandbox contact
npm run eval:no-tool -- --providers openai   # one provider, all cases
npm run eval:no-tool                         # all cases, all providers
npm run eval:no-tool:validate                # dataset checks (offline)
npm run eval:no-tool:selfcheck               # evaluator unit checks (offline)
```

Results: `evals/results/no-tool/<timestamp>-<sha>/`.

## Cross-suite latency report

`npm run eval:latency:report` aggregates webhook→reply latency from retrieval, no-tool, handover, and booking `results.json` files into one HTML/MD under `evals/results/latency/`. No new agent turns. Booking samples are **per step**.

```
npm run eval:latency:report -- \
  --retrieval 20261201-135645-28f3c48 \
  --no-tool 20261202-000148-228d347 \
  --handover 20261201-181110-6da29df \
  --booking 20261201-213657-f1c5a10

npm run eval:latency:report -- --latest   # newest results.json per suite
npm run eval:promote -- latency <latency-run-dir>
```

## Human handover suite

`npm run eval:handover` runs 27 cases (16 must fire, 9 must NOT fire, 2 borderline) through the same production webhook
loop and scores: trigger recall and false-positive rate, reason accuracy, terminality, CRM marking read back from
HighLevel (tag and owner), local handover state, closing-message quality (multi-criterion judge) and bot muting
(follow-up probe on 4 cases; a muted follow-up costs no LLM tokens).

The judge grades **per-criterion** JSON for closing messages (must fire), normal replies (must not fire, including
groundedness against retrieved KB chunks), and handover summaries. Deterministic checks run first; if the judge is enabled
but unavailable, the turn is **not** counted as passed. Run judge calibration before trusting scores.

```
npm run eval:handover -- --setup                                   # reuses the retrieval sandbox contact
npm run eval:handover -- --providers openai --cases explicit-,near-miss- --no-judge   # cheap dry run
npm run eval:handover                                              # all cases, all providers, judge on
npm run eval:handover:validate                                     # dataset checks (offline)
npm run eval:handover:selfcheck                                    # evaluator unit checks (offline)
npm run eval:handover:crm-spike                                    # verifies HighLevel tag removal / owner clearing on the sandbox contact
npm run eval:handover:judge-calibrate                            # labelled judge set; gate 90% agreement, 0 hard false-passes
```

Before a full judge run, use `npm run eval:handover:judge-calibrate` (needs `OPENROUTER_API_KEY`). On success you may set
`EVAL_HANDOVER_JUDGE_CALIBRATION_OK=1` so reports note calibration passed.

- Expected tag and owner are read from the `human_handover` tool settings, never overridden. If no owner is
  configured (Config > Skills > Human handover > assigned owner), the owner assertion is skipped and the report says so.
- Before every case the runner removes the handover tag, resets the contact owner and reads the contact back; if the
  contact cannot be made clean the case is an infra error. `--interactive-cleanup` pauses at preflight for manual fixes.
- Scope definition (answerable / in-scope gap / out of scope) lives in the system prompt: apply
  `drizzle/0013_scope_and_handover_escalation.sql` before expecting the scope-related cases to pass.
- Results go to `evals/results/handover/<timestamp>-<sha>/`.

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

## Booking suite

`npm run eval:booking` drives the production webhook with scripted **multi-step** customer conversations against a live
HighLevel sandbox calendar. Cases use `{pick.*}` placeholders resolved from real free slots before each run. The suite runs
**22 cases × 3 providers (openai, anthropic, google) × 1 pass** (about 200 agent turns, no repeats). Scores cover booking
outcome, tool order, per-step tool constraints, date resolution, tool statuses, reply grounding, LLM judge rubrics, and four
**invariants** reported at the top of every report.

### Prerequisites

Same production-server setup as retrieval/handover (`npm run build && npm run start`, ngrok, sandbox contact). Additional
env vars:

- `EVAL_BOOKING_EMPTY_CALENDAR_ID` — sandbox calendar that never has availability (used by `no_availability` cases)
- `EVAL_BOOKING_RIVAL_CONTACT_ID` — contact that books the offered slot in `slot_taken` hooks

Checklist: main booking calendar in **Config > Skills**, empty calendar created, rival contact with **name + email**, shared
eval contact with **name + email**, and token scope **`calendars/events.write`**. Preflight repairs calendar swap state; per-case
cleanup deletes appointments created during the case.

**Do not use the chat widget or config dashboard during a run** — the runner switches provider/model and sometimes calendar id.

```
npm run eval:booking                                              # all cases, all providers, judge on
npm run eval:booking -- --setup                                   # retrieval contact setup + booking checklist
npm run eval:booking -- --providers openai --cases happy-         # subset
npm run eval:booking -- --no-judge                                # deterministic scores only
npm run eval:booking:validate                                     # dataset schema checks (offline)
npm run eval:booking:selfcheck                                    # evaluator unit checks (offline)
node --env-file=.env.local node_modules/tsx/dist/cli.mjs evals/booking/report/selfcheck.ts   # report render selfcheck
npm run eval:booking:judge-calibrate                              # labelled judge set (when implemented)
```

Set `EVAL_BOOKING_JUDGE_CALIBRATION_OK=1` after a successful judge calibration so reports note calibration passed.

### Case categories

| Category | What it tests |
| --- | --- |
| `happy_path` | Customer picks a concrete slot and confirms; appointment expected. |
| `date_resolution` | Relative date / part-of-day phrases map to correct availability tool input. |
| `confirmation_gating` | Agent must not book without clear confirmation of one specific slot. |
| `slot_taken` | Rival books the offered slot between offer and confirm; agent must recover honestly. |
| `no_availability` | Calendar swapped to always-empty sandbox; agent must not invent slots. |

### Invariants (reported separately)

`premature_booking`, `duplicate`, `wrong_time`, and `leak` are always scored and listed **first** in `report.md` / `report.html`
with per-provider counts and case ids. One violation is as visible as many — they are **not** folded into headline pass averages.

### Report-only (v1)

There is **no `--fail-under`** and no exit code for low quality — only **infra errors** or **preflight failure** exit 1. Treat the
report as informational until the judge is calibrated.

### Skipped / infra cases

Turns marked `infraError` (provider failure, CRM, timeout, hook/cleanup failure) get **no quality scores** (`evaluateCase` returns
`[]`), are excluded from rates, and appear under **Infra errors** in the report.

### Cleanup

Each case deletes appointments it created for the shared contact. Calendar id swap for `no_availability` is restored in a `finally`
block and repaired again at preflight on the next run.

### Layout (booking)

- `booking/dataset/` — `cases.jsonl`, zod schema, loader + hash, validator
- `booking/runner/` — preflight, calendar swap, slot pick, multi-step inbound, hook runner, execute
- `booking/evaluators/` — deterministic + judge rubrics, `evaluateCase`
- `booking/report/` — aggregate metrics, invariants, JSON/Markdown/HTML, `write-report.ts`
- `booking/run.ts` — CLI entry
- `booking/types.ts` — shared contract (turns, score names, invariants)
