# Quality assurance (eval suites)

How agent behavior is measured against the HighLevel sandbox. Setup commands live in [evals/README.md](../evals/README.md).

## Philosophy

- **Production path:** Suites drive the **real** `POST /api/webhooks/highlevel` handler on a **production build** (`npm run build && npm run start`), not an in-process mock.
- **One sandbox contact:** Shared eval contact and conversation (cached in `evals/.eval-state.json` after `npm run eval:retrieval -- --setup`).
- **Isolation:** Cases archive prior thread state in the DB without breaking `agent_runs` foreign keys; runner switches stored provider/model during the run and restores on exit.
- **Determinism first:** Tool-call checks, CRM readbacks, invariants, and regex gates run before any LLM judge.
- **Judge outside tested families:** Default judge models sit outside OpenAI / Anthropic / Google under test so providers do not grade themselves.

## Reproduce everything

```bash
npm run eval:all
```

Runs **retrieval → no-tool → handover → booking**, all cases, providers `openai`, `anthropic`, `google`, **one pass** each. Stops on first suite preflight/infra failure.

| Suite | Command | Reports |
| --- | --- | --- |
| Retrieval | `npm run eval:retrieval` | `evals/results/<timestamp>-<sha>/` |
| No-tool | `npm run eval:no-tool` | `evals/results/no-tool/<timestamp>-<sha>/` |
| Harness latency | `npm run eval:latency:report` | `evals/results/latency/<timestamp>-<sha>/` |
| Handover | `npm run eval:handover` | `evals/results/handover/<timestamp>-<sha>/` |
| Booking | `npm run eval:booking` | `evals/results/booking/<timestamp>-<sha>/` |

Each quality-suite run writes `results.json`, `report.md`, `report.html`. `eval:latency:report` builds a **cross-suite** latency HTML (suite × provider p50/p95, per-suite tables) from those results without new agent turns.

**Before any full run:** production server on the tunnel port, `npm run kb:ingest`, eval setup done, booking calendar env vars set (`EVAL_BOOKING_*` in `.env.example`). Do not use the widget or `/developers` config during a run.

## Suite summaries

### Retrieval (28 cases)

Categories: `kb_lookup`, `chitchat`, `skill_only`, `ambiguous`, `followup`, `kb_absent`. Scores include retrieval trigger, ranking (precision/recall/MRR), groundedness, abstention, required/forbidden facts, latency (webhook receipt → reply stored). Optional `--langfuse` publish. Optional `--fail-under` for pass-rate gate (retrieval only).

Offline checks: `npm run eval:retrieval:validate`, `npm run eval:retrieval:selfcheck`.

### No-tool (10 cases)

Greetings, thanks, acks, farewells — every turn must use **zero tools** and return a non-empty reply. Scores latency (p50/p95 vs 3s/6s SLO) and publishes a **quickest turns** ranking in `report.html`. Included in the cross-suite latency report via `npm run eval:latency:report`. Deterministic only (no judge).

Offline: `npm run eval:no-tool:validate`, `npm run eval:no-tool:selfcheck`.

### Handover (27 cases)

Must-fire vs must-not-fire handover, reason accuracy, terminality, CRM tag/owner readback, local `handed_over_at`, closing-message and summary **multi-criterion judge**, bot-mute follow-up probes. Apply migration `0013` for scope-related cases. Calibration: `npm run eval:handover:judge-calibrate` → set `EVAL_HANDOVER_JUDGE_CALIBRATION_OK=1` when gate passes.

Offline: `npm run eval:handover:validate`, `npm run eval:handover:selfcheck`, `npm run eval:handover:crm-spike`.

### Booking (22 cases, multi-step)

Live calendar, `{pick.*}` slots from real free slots, categories: happy path, date resolution, confirmation gating, slot taken, no availability. **Four invariants** (`premature_booking`, `duplicate`, `wrong_time`, `leak`) listed first in reports. **v1:** no `--fail-under` — quality is report-only; only preflight/infra exit 1.

Offline: `npm run eval:booking:validate`, `npm run eval:booking:selfcheck`.

## Judge calibration

Handover and booking ship labelled sets and `npm run eval:*:judge-calibrate` (90% agreement target, zero hard false-passes). Until calibration passes, treat judge-heavy scores as directional.

## What a baseline run taught us

Run `20261201-010233-7400a4a` (documented in builders log): many failures traced to a **1,200-character chunk cap**, evaluator false negatives, and prompt gaps — not only model quality. Subsequent prompt/KB/evaluator changes moved the dataset hash; compare runs by git sha and hashes in `results.json`.

Assignment latency targets (p50 ≤ 3s) were missed by some providers in that baseline; p95 was closer for Google/OpenAI.

## Honest gaps

| Gap | Notes |
| --- | --- |
| No CI pipeline | Evals are manual local runs |
| Live widget scenarios | Several phase build logs list handover/booking live tests as incomplete |
| Booking quality gate | Report-only; no enforced pass threshold |
| Token cost in artifacts | `results.json` does not store usage; cost is not reproducible from reports alone |
| Cross-suite index | Three separate report directories; no unified dashboard |