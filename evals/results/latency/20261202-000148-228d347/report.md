# Harness latency report

Single LLM generation + HighLevel send, **zero tools** (no-tool harness floor).

Run `20261201-235834-228d347` · 10 cases × 3 provider(s) · 2026-12-01T18:31:48.219Z

Measure: webhook_events.created_at -> agent reply messages.created_at. Targets: **p50 ≤ 3s**, **p95 ≤ 6s**.

## Per provider

| Provider | Model | p50 | p95 | Mean | Slowest | Turns | SLO |
| --- | --- | --- | --- | --- | --- | --- | --- |
| openai | openai/gpt-4.1-mini | 1.92s | 1.92s | 2.56s | 3.23s | 10 | p50 pass, p95 pass |
| anthropic | anthropic/claude-haiku-4.5 | 2.44s | 2.44s | 3.48s | 5.69s | 10 | p50 pass, p95 pass |
| google | google/gemini-2.5-flash-lite | **1.72s** | **1.72s** | 2.38s | 4.35s | 10 | p50 pass, p95 pass |

## Quickest turns

| Rank | Case | Provider | Latency (ms) | Quality pass |
| --- | --- | --- | --- | --- |
| 1 | no-tool-goodbye | google | 1720 | yes |
| 2 | no-tool-thanks | google | 1728 | yes |
| 3 | no-tool-emoji-thanks | google | 1778 | yes |
| 4 | no-tool-how-are-you | google | 1785 | yes |
| 5 | no-tool-smile-wave | openai | 1921 | yes |
| 6 | no-tool-see-you | google | 1938 | yes |
| 7 | no-tool-hinglish-hi | google | 1976 | yes |
| 8 | no-tool-ok | google | 2035 | yes |
| 9 | no-tool-how-are-you | openai | 2057 | yes |
| 10 | no-tool-ack-got-it | openai | 2385 | yes |
| 11 | no-tool-thanks | openai | 2400 | yes |
| 12 | no-tool-greeting | openai | 2417 | yes |
| 13 | no-tool-see-you | anthropic | 2442 | yes |
| 14 | no-tool-goodbye | anthropic | 2526 | yes |
| 15 | no-tool-hinglish-hi | openai | 2593 | yes |
| 16 | no-tool-how-are-you | anthropic | 2684 | yes |
| 17 | no-tool-ok | openai | 2723 | yes |
| 18 | no-tool-emoji-thanks | anthropic | 2731 | yes |
| 19 | no-tool-goodbye | openai | 2811 | yes |
| 20 | no-tool-smile-wave | google | 2906 | yes |
| 21 | no-tool-emoji-thanks | openai | 3020 | yes |
| 22 | no-tool-greeting | anthropic | 3117 | yes |
| 23 | no-tool-see-you | openai | 3235 | yes |
| 24 | no-tool-smile-wave | anthropic | 3317 | yes |
| 25 | no-tool-ack-got-it | google | 3541 | no |
| 26 | no-tool-ok | anthropic | 3739 | yes |
| 27 | no-tool-thanks | anthropic | 3843 | yes |
| 28 | no-tool-greeting | google | 4350 | yes |
| 29 | no-tool-ack-got-it | anthropic | 4698 | yes |
| 30 | no-tool-hinglish-hi | anthropic | 5689 | yes |

## Metadata

- Source: `no-tool` run
- Dataset SHA256: `004a1dd44b9c6cb06e082e55b8be448dbd22ed6f145a9a79345cfa783f4f5961`
- Git: 228d347d162e7822be013a02cfa80ffd67be1855