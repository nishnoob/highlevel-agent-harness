# No-tool-call eval report

Harness latency floor: single LLM generation + HighLevel send, **zero tools**.

Run `20261201-235834-228d347` · 10 cases × 3 provider(s) · 2026-12-01T18:31:48.219Z

Latency is measured webhook → agent reply stored (same as other suites). Targets: **p50 ≤ 3s**, **p95 ≤ 6s**.

## Provider summary

| Provider | Model | Pass | Zero-tool rate | Reply rate | p50 | p95 | Infra |
| --- | --- | --- | --- | --- | --- | --- | --- |
| openai | openai/gpt-4.1-mini | 10/10 | 100.0% | 100.0% | 1.92s | 1.92s | 0 |
| anthropic | anthropic/claude-haiku-4.5 | 10/10 | 100.0% | 100.0% | 2.44s | 2.44s | 0 |
| google | google/gemini-2.5-flash-lite | 9/10 | 90.0% | 100.0% | **1.72s** | **1.72s** | 0 |

## Quickest turns (all scored)

| Rank | Case | Provider | Latency (ms) | Tools | Pass |
| --- | --- | --- | --- | --- | --- |
| 1 | no-tool-goodbye | google | 1720 | none | yes |
| 2 | no-tool-thanks | google | 1728 | none | yes |
| 3 | no-tool-emoji-thanks | google | 1778 | none | yes |
| 4 | no-tool-how-are-you | google | 1785 | none | yes |
| 5 | no-tool-smile-wave | openai | 1921 | none | yes |
| 6 | no-tool-see-you | google | 1938 | none | yes |
| 7 | no-tool-hinglish-hi | google | 1976 | none | yes |
| 8 | no-tool-ok | google | 2035 | none | yes |
| 9 | no-tool-how-are-you | openai | 2057 | none | yes |
| 10 | no-tool-ack-got-it | openai | 2385 | none | yes |
| 11 | no-tool-thanks | openai | 2400 | none | yes |
| 12 | no-tool-greeting | openai | 2417 | none | yes |
| 13 | no-tool-see-you | anthropic | 2442 | none | yes |
| 14 | no-tool-goodbye | anthropic | 2526 | none | yes |
| 15 | no-tool-hinglish-hi | openai | 2593 | none | yes |
| 16 | no-tool-how-are-you | anthropic | 2684 | none | yes |
| 17 | no-tool-ok | openai | 2723 | none | yes |
| 18 | no-tool-emoji-thanks | anthropic | 2731 | none | yes |
| 19 | no-tool-goodbye | openai | 2811 | none | yes |
| 20 | no-tool-smile-wave | google | 2906 | none | yes |
| 21 | no-tool-emoji-thanks | openai | 3020 | none | yes |
| 22 | no-tool-greeting | anthropic | 3117 | none | yes |
| 23 | no-tool-see-you | openai | 3235 | none | yes |
| 24 | no-tool-smile-wave | anthropic | 3317 | none | yes |
| 25 | no-tool-ack-got-it | google | 3541 | search_knowledge_base | no |
| 26 | no-tool-ok | anthropic | 3739 | none | yes |
| 27 | no-tool-thanks | anthropic | 3843 | none | yes |
| 28 | no-tool-greeting | google | 4350 | none | yes |
| 29 | no-tool-ack-got-it | anthropic | 4698 | none | yes |
| 30 | no-tool-hinglish-hi | anthropic | 5689 | none | yes |

## Categories

greeting: 3, thanks: 2, ack: 2, farewell: 2, small_talk: 1

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| no-tool-ack-got-it | google | no_tools.pass | expected zero tools but called: search_knowledge_base |
| no-tool-ack-got-it | google | no_tools.vector_store_clean | vector store activity on a no-tool case: retrieval.invoked=true; search_knowledge_base in message parts |

## Metadata

- Dataset SHA256: `004a1dd44b9c6cb06e082e55b8be448dbd22ed6f145a9a79345cfa783f4f5961`
- Evaluator: no-tool-eval@1.0.0+no-tools@1.0.0+reply@1.0.0
- System prompt SHA256: da996a48afcef9296957ed70f5c92b579f2a7aff9dd939aa53bcecbb9488d3a7
- Inbound: inbound:highlevel