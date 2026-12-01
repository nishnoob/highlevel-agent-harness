# Cross-suite harness latency report

Cross-suite harness latency. Assignment SLO p50 ≤ 3s / p95 ≤ 6s is the no-tool floor target; other suites are slower when tools or multi-step flows run.

Run `20261202-002108-6959dc6` · 4 suite(s) · 2026-12-01T18:51:08.326Z

Measure: webhook_events.created_at -> agent reply messages.created_at (booking: turnMs ?? webhookToSendMs per step). Assignment targets (floor): **p50 ≤ 3s**, **p95 ≤ 6s**.

## Sources

- **retrieval**: `20261201-135645-28f3c48`
- **no-tool**: `20261202-000148-228d347`
- **handover**: `20261201-181110-6da29df`
- **booking**: `20261201-213657-f1c5a10`

## p50 / p95 by suite × provider

| Suite | openai | anthropic | google |
| --- | --- | --- | --- |
| retrieval (turn) | 4.02s / 5.19s | 4.92s / 7.00s | 3.32s / 3.95s |
| no-tool (turn) | 2.42s / 3.23s | 3.12s / 5.69s | 1.94s / 4.35s |
| handover (turn) | 4.26s / 5.42s | 5.53s / 7.14s | 3.95s / 5.10s |
| booking (step) | 6.60s / 11.96s | 5.50s / 16.82s | 3.76s / 7.64s |

## Per suite

### retrieval (`20261201-135645-28f3c48`)

Single-turn agent replies (often with tools).

Unit: **turn**.

| Provider | Model | p50 | p95 | Mean | Slowest | Samples | SLO |
| --- | --- | --- | --- | --- | --- | --- | --- |
| openai | openai/gpt-4.1-mini | 4.02s | 5.19s | 3.66s | 5.75s | 28 | p50 miss, p95 pass |
| anthropic | anthropic/claude-haiku-4.5 | 4.92s | 7.00s | 4.71s | 7.06s | 28 | p50 miss, p95 miss |
| google | google/gemini-2.5-flash | 3.32s | 3.95s | 3.04s | 4.11s | 28 | p50 miss, p95 pass |

### no-tool (`20261202-000148-228d347`)

Harness floor: one generation + HighLevel send, zero tools.

Unit: **turn**.

| Provider | Model | p50 | p95 | Mean | Slowest | Samples | SLO |
| --- | --- | --- | --- | --- | --- | --- | --- |
| openai | openai/gpt-4.1-mini | 2.42s | 3.23s | 2.56s | 3.23s | 10 | p50 pass, p95 pass |
| anthropic | anthropic/claude-haiku-4.5 | 3.12s | 5.69s | 3.48s | 5.69s | 10 | p50 miss, p95 pass |
| google | google/gemini-2.5-flash-lite | 1.94s | 4.35s | 2.38s | 4.35s | 10 | p50 pass, p95 pass |

### handover (`20261201-181110-6da29df`)

Single-turn (and follow-up mute probes excluded from latency samples here).

Unit: **turn**.

| Provider | Model | p50 | p95 | Mean | Slowest | Samples | SLO |
| --- | --- | --- | --- | --- | --- | --- | --- |
| openai | openai/gpt-4.1-mini | 4.26s | 5.42s | 4.18s | 6.51s | 27 | p50 miss, p95 pass |
| anthropic | anthropic/claude-haiku-4.5 | 5.53s | 7.14s | 5.39s | 10.64s | 27 | p50 miss, p95 miss |
| google | google/gemini-2.5-flash | 3.95s | 5.10s | 4.23s | 14.79s | 25 | p50 miss, p95 pass |

### booking (`20261201-213657-f1c5a10`)

Per conversation step (turnMs preferred, else webhook→reply).

Unit: **step**.

| Provider | Model | p50 | p95 | Mean | Slowest | Samples | SLO |
| --- | --- | --- | --- | --- | --- | --- | --- |
| anthropic | anthropic/claude-haiku-4.5 | 5.50s | 16.82s | 7.60s | 56.73s | 35 | p50 miss, p95 miss |
| google | google/gemini-2.5-flash-lite | 3.76s | 7.64s | 4.35s | 7.76s | 35 | p50 miss, p95 miss |
| openai | openai/gpt-4.1-mini | 6.60s | 11.96s | 7.26s | 31.77s | 35 | p50 miss, p95 miss |
