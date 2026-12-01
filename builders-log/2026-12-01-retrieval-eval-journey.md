# 2026-12-01: Retrieval eval journey, from the first run to the current state

## Goal

Record how the retrieval evaluation suite was designed, what the first full run looked like (models, cases, configuration, results), what we learned from it, and what changed afterwards. Someone reading this should be able to tell which numbers belong to which state of the code.

Sources: the eval artifacts under `evals/results/`, the RCA `evals/results/rca-20261201-010233-7400a4a.md`, the commits `7400a4a` and `28ae2f3`, and the working-tree state checked on 2026-12-01 at about 12:55 PM IST.

## Summary

- **Baseline run:** run ID `20261201-010233-7400a4a`, 28 cases, 3 providers, 84 agent turns, 59 LLM-judged turns. It ran on commit `7400a4a` with the eval suite uncommitted. Agent turns ran 1:02 AM to 1:31 AM IST on Dec 1.
- **Headline:** Google passed 24 of 28 (85.7%), OpenAI 20 of 28 (71.4%), Anthropic 18 of 28 (64.3%). No provider met the p50 target of 3 s. Only Google was close (3.28 s).
- **Main finding:** most failures were not caused by the models. They came from a 1,200-character cap on retrieved chunks, two evaluators that gave false failures, and gaps in the system prompt and skill text. See [What we learned](#what-we-learned).
- **Since the baseline:** the judge changed from Grok to DeepSeek, the Anthropic default changed from Sonnet to Haiku, and the HTML report and the RCA were added. The fixes proposed in the RCA have not been implemented yet.

## Part 1: State of the first run

### Models

| Role | Model used in baseline | Current default (code) | Notes |
| --- | --- | --- | --- |
| Under test: OpenAI | `openai/gpt-4.1-mini` | `openai/gpt-4.1-mini` | Production config stores temperature 0.4. The eval forces 0. |
| Under test: Anthropic | `anthropic/claude-sonnet-4.5` | `anthropic/claude-haiku-4.5` | Default changed in `src/lib/llm/catalog.ts` after the run started, so the baseline Anthropic numbers are for Sonnet. |
| Under test: Google | `google/gemini-2.5-flash` | `google/gemini-2.5-flash` | |
| LLM judge | `x-ai/grok-4.6` | `deepseek/deepseek-v4-flash` | Grades groundedness and abstention. Grok was chosen to sit outside the three providers under test, so no provider grades its own answers. |
| Embeddings | `openai/text-embedding-3-small` | same | Embeds KB search queries. |

All calls go through OpenRouter.

### Configuration at baseline

| Setting | Value |
| --- | --- |
| Retrieval | cosine similarity, top K = 4, RAG threshold 0.45, chunker v1 |
| Knowledge base | 18 documents, 20 chunks, SHA256 `9374d519…` |
| Chunk content cap | 1,200 characters per returned chunk (`src/lib/kb/search.ts`) |
| System prompt | SHA256 `bbc33533…` (1,182 characters) |
| Skill instructions | SHA256 `d2df9b81…` |
| Dataset | 28 cases, SHA256 `47ac7ead…` |
| Repeats | 1 per case per provider |
| Temperature | 0 (eval override) |
| Evaluator version | `retrieval-eval@1.0.0` (groundedness 1.0.0) |
| Latency measure | `webhook_events.created_at` to the agent reply's `messages.created_at`, on the user's own running production build |
| Langfuse | Enabled. Published 28 dataset items, 84 run items, and 667 scores with no errors. |

### Dataset

28 cases in `evals/retrieval/dataset/cases.jsonl`. Each case defines an expected retrieval decision, the expected document ID where one applies, a verbatim evidence quote, required facts, and forbidden claims. A validator checks every document ID and quote against `knowledge-base/` before a run starts.

| Category | Cases | What it tests | Example IDs |
| --- | --- | --- | --- |
| `kb_lookup` | 11 | Must search. Warranty, financing, vehicle specs, showroom hours, documentation, complaints, purchasing and return policies. | `kb-warranty-duration`, `kb-financing-no-emi-guarantee`, `kb-complaint-recording-details` |
| `chitchat` | 4 | Must not search. Greetings and small talk. | `chitchat-greeting`, `chitchat-thanks` |
| `skill_only` | 5 | Must not search. Two booking, one contact update, two human handover. | `skill-book-showroom-visit`, `skill-handover-frustrated` |
| `ambiguous` | 2 | Search or a clarifying question both allowed. Scored on behavior only. | `ambiguous-vague-car` |
| `followup` | 3 | Uses seeded history from earlier turns. | `followup-reservation-hours` |
| `kb_absent` | 3 | Answer is not in the KB. Must abstain or hand over without inventing. Retrieval marked optional, so these feed only the abstention check. | `absent-creta-sunroof`, `absent-creta-monthly-emi` |

Dataset review before the run (chat [Build the retrieval eval suite](51c015e0-1e65-4273-82f5-3dc58da5920d)):

- The sunroof case's forbidden claims included the words "panoramic sunroof". A correct "I can't confirm the panoramic sunroof" reply would have been marked as a hallucination. The phrases were changed to affirmative statements only.
- The Creta owners follow-up required the bare digit `1`, which matches any `1` in a reply, including `10`. That required fact was removed.
- Seeded history values (₹10,000 booking, ₹11,25,000 price, 2022, White) were checked against the KB.

### Evaluators

| Evaluator | Measures | Method |
| --- | --- | --- |
| Trigger | Retrieval precision, recall, F1. Also "vector store never called" on negative cases. | Tool-call parts stored in `messages.parts`, plus the `idx_scan` delta on the HNSW index as a secondary signal. |
| Ranking | Precision@K, Recall@K, MRR, end-to-end MRR | Document-level. Precision@K divides by the distinct documents retrieved, capped at K. |
| Groundedness | Are reply claims supported by retrieved chunks? | Two layers: a deterministic check that every number in the reply appears in the chunks or the customer's input, and an LLM judge that splits the reply into atomic claims. Skipped when nothing was retrieved. |
| Abstention | On absent cases, did the reply admit the gap or hand over, without invented facts? | Regex acknowledgment list, plus a judge pass. The deterministic result gates the final pass. |
| Behavior | Required facts present, forbidden claims absent | Literal substring matching after normalization. |

A case passes only when every evaluator that applies to it passes for that provider. Infra errors (provider, CRM, timeout) are excluded from quality metrics and listed separately. The baseline had zero infra errors.

### Design decisions

These were settled in the build chat ([Build the retrieval eval suite](51c015e0-1e65-4273-82f5-3dc58da5920d)) and in the setup chat ([Setup walkthrough and first run](fb2ddf8e-c35e-4255-8a2a-0a84330e9b20)).

1. **Drive the real webhook route, not a simulation.** The first plan skipped the HTTP handler and signature check. The user rejected that, because the goal was production latency. The eval posts a synthetic inbound message through the HighLevel "Add an inbound message" API, and the user's own production build receives the real webhook through ngrok.
2. **The eval never starts a server.** The user runs their own production build (`npm run build && npm run start`) on the ngrok port. The eval runs a warm-up message first and stops with a clear error if the webhook never arrives.
3. **One persistent sandbox contact.** Each case gets a synthetic conversation ID with its history written straight into the local database. Per-case HighLevel contacts and conversations were dropped.
4. **Case isolation without deleting rows.** Earlier messages and runs are moved to an archive conversation. Deleting them would break the `agent_runs.trigger_message_id` links, and the traces need to stay inspectable.
5. **Sequential runs, with config switching.** The eval switches the stored provider and model for each provider, then restores the original afterwards. Ctrl+C restores it too. Nobody should use the widget or dashboard during a run.
6. **Latency excludes the inbound API call and HighLevel delivery.** It runs from webhook receipt to the reply being stored, so the number reflects what the app controls.
7. **Langfuse is optional.** Repo JSONL is the source of truth. `--langfuse` mirrors the cases into a dataset and posts one run per provider with scores. Local JSON and Markdown reports do not depend on it.
8. **Judge outside the tested families.** The default judge was `x-ai/grok-4.6`.
9. **Outputs.** `results.json`, `report.md`, a `latest` link under `evals/results/`, and a `--fail-under` threshold for CI use.
10. **Build discipline.** The suite lives under `evals/`, which is excluded from `tsconfig.json` so `next build` does not type-check it. Implementation was split across subagents (dataset, evaluators, reporting, Langfuse publisher), and the parent agent reviewed each one.

## Part 2: Baseline results

### Summary

| Provider | Pass rate | Trigger P / R / F1 | VS clean (vector store not called on negatives) | P@K | R@K | MRR | e2e MRR | Grounded | Abstention | p50 | p95 | Infra errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OpenAI | 71.4% (20/28) | 1.000 / 0.857 / 0.923 | 100% | 0.521 | 1.000 | 0.958 | 0.821 | 70.6% | 33.3% | 4,150 ms | 5,054 ms | 0 |
| Anthropic (Sonnet 4.5) | 64.3% (18/28) | 1.000 / 0.929 / 0.963 | 100% | 0.609 | 1.000 | 0.962 | 0.893 | 52.9% | 66.7% | 6,279 ms | 8,857 ms | 0 |
| Google | 85.7% (24/28) | 1.000 / 0.929 / 0.963 | 100% | 0.705 | 1.000 | 1.000 | 0.929 | 87.5% | 100% | 3,283 ms | 4,344 ms | 0 |

### Against the assignment latency targets (p50 ≤ 3 s, p95 ≤ 6 s)

| Provider | p50 | p50 status | p95 | p95 status |
| --- | --- | --- | --- | --- |
| OpenAI | 4.15 s | Fail (+1.15 s) | 5.05 s | Pass |
| Anthropic | 6.28 s | Fail (+3.28 s) | 8.86 s | Fail (+2.86 s) |
| Google | 3.28 s | Fail (+0.28 s) | 4.34 s | Pass |

The HTML report colour-codes these cells against the targets.

### Per-category pass matrix

| Category | OpenAI | Anthropic | Google |
| --- | --- | --- | --- |
| kb_lookup (11) | 6 | 4 | 7 |
| chitchat (4) | 4 | 4 | 4 |
| skill_only (5) | 5 | 5 | 5 |
| ambiguous (2) | 2 | 2 | 2 |
| followup (3) | 3 | 1 | 3 |
| kb_absent (3) | 0 | 2 | 3 |

Every provider passed all chit-chat, skill-only, and ambiguous cases. The losses are all in knowledge-base answers, follow-ups, and absent-fact handling.

### Failures

22 provider-case failures in total: OpenAI 8, Anthropic 10, Google 4.

- **Failed on all three providers (3 cases):** `kb-complaint-recording-details`, `kb-financing-no-emi-guarantee`, `kb-ownership-transfer-assistance`. The report notes these are likely dataset, KB, or retrieval problems rather than a single model issue.
- **Failed on two providers (3 cases):** `absent-creta-monthly-emi` (OpenAI, Anthropic), `kb-warranty-duration` (OpenAI, Anthropic), `kb-warranty-tyres-excluded` (OpenAI, Google).
- **Failed on one provider (7 cases):** `absent-creta-sunroof` (OpenAI), `absent-showroom-street-address` (OpenAI), `followup-reservation-hours` (Anthropic), `followup-warranty-exclusions` (Anthropic), `kb-financing-lender-documents` (Anthropic), `kb-test-drive-slot-length` (Anthropic), `kb-vehicle-seltos-fuel` (Anthropic).

Check-level failures by taxonomy (one case can fail several checks): `ungrounded_claim` 16, `missing_required_fact` 9, `missed_retrieval` 4, `failed_abstention` 3.

## Part 3: What we learned

The RCA ([Improvement suggestions and RCA](b26b419b-5e70-45f8-a4fa-7718cd533544)) traced each failure to one of four layers. Its conclusion: most failures come from retrieval and evaluators, not from the model or the skill text.

### 1. The 1,200-character cap hides facts

- 13 of the 18 KB documents are longer than 1,200 characters. The search tool truncates each returned chunk at that length (`CONTENT_MAX_CHARS` in `src/lib/kb/search.ts`).
- The agent, the captured data, and the judge all see the same truncated text. A line like "does not guarantee any specific interest rate or EMI" sits past the cut in `12-financing-policy`, so the agent never saw it.
- The report did not record truncation, so this was invisible from `report.md` alone. The RCA recommends recording chunk size and truncation per retrieval.
- The cap is still 1,200 characters in the current code. Nothing has been changed yet.

### 2. Two evaluators gave false failures

- **Abstention:** correct replies such as "does not specify" or "check with the sales team" did not match the acknowledgment regex list. The deterministic result gates the pass, so a correct judge verdict could not save them.
- **Required facts:** literal substring matching failed valid paraphrases ("full name" for "Customer name", "can't guarantee" for "does not guarantee", "RC transfer process" for "assists customers with the process").

### 3. The prompt and skill text leave room for error

- Search was discretionary ("use `search_knowledge_base` when you need…"). OpenAI skipped the search on the financing-guarantee question, and all three providers skipped it on the complaint question.
- The grounding rule only covered empty results. It did not cover results that come back without the specific fact asked for. Anthropic filled that gap with invented tenure options ("3, 5, or 7 years"), which is a real model error.
- Complaints are routed three ways: the handover skill hands all complaints to a person, the KB skill sends "support process" questions to search, and policy 18 supports either depending on severity. Google handed over, while OpenAI and Anthropic asked for details without searching. The expected behavior for this case is itself ambiguous and needs a product decision.
- The production config stores temperature 0.4, but the eval forces 0. The RCA recommends running at both settings before treating the prompt as stable.

### 4. Single-run numbers are noisy

With 28 cases and one repeat, a 2 to 3 case gap between providers is within noise. The RCA recommends at least 3 repeats before drawing conclusions.

### 5. Latency: tool round trips dominate

From the Langfuse traces ([Latency breakdown from the report](931a0cec-4440-4fac-8a78-9bed3ce99d06)):

- Turns that call a tool take about twice as long as turns that do not. Almost every KB case calls the tool.
- Each knowledge-base lookup costs about 0.7 s for the embedding call to OpenRouter. The vector search itself takes about 6 ms.
- The HighLevel send costs about 0.6 s on every turn, on every provider.
- Handover turns make a second model call after the handover tool runs, which costs 0.9 to 2.6 s. The existing `fallbackFinalMessage` could be sent directly instead.
- Anthropic has no prompt-caching hits across 50 generations. Its calls send about 2,550 input tokens, against about 1,570 for OpenAI and Google, which hit cache on roughly half their calls. Cache hits did not shorten time to first token for OpenAI or Google, so caching explains part of Anthropic's gap at most.
- Anthropic's no-tool chit-chat median is about 3.0 s, so its p50 target is out of reach even without tools.
- Webhook and Langfuse overhead is not the cause. `webhookToSendMs` and `turnMs` agree within about 20 ms.

### 6. The judge: DeepSeek is not a drop-in replacement

A re-grade of the saved baseline turns with DeepSeek is summarized in [Judge and cost follow-up](062945af-28f8-4794-86f0-d6617a2c8a55). Results:

- Abstention: 8 of 8 verdicts agreed with Grok.
- Groundedness: on 46 comparable turns, Grok passed 33 and DeepSeek passed 43. DeepSeek disagreed on 12 turns: 11 where it passed and Grok failed, and 1 the other way. A hand check against the KB text sorted 9 of the 12: 4 where DeepSeek was right (Grok was too strict), 4 arguable, and 1 where DeepSeek was wrong (it flagged the sunroof admission as a claim, when an admission is not a claim).
- DeepSeek extracts fewer, coarser claims, so "all supported" is easier to reach. On one case Grok found 14 claims and DeepSeek found 4.
- Reasoning-token risk: DeepSeek used the full 2,048 output tokens on reasoning in one diagnostic call and returned empty text. Grok never hit this in 59 calls. The output cap was raised to 8,192 (uncommitted). After that change, 0 of 50 re-grades failed.

Verdict: DeepSeek is usable but more lenient, and it errs in both directions. A hand review of about 10 verdicts is recommended before trusting it on a full run.

### 7. Cost

- Judging cost more than the agent turns. Grading had cost about $0.43 at one check during the run. OpenRouter key spend reached about $1.14 while grading was running, and the key cap was raised from $2 to about $3.
- `results.json` does not store token usage, so a run's cost cannot be reproduced from its artifacts. Estimates in chat were built on assumed token counts.
- Running each case in its own conversation would not reduce cost. Each case already starts clean, and each model call is stateless.

### 8. Process lessons

- The Anthropic model was wrong for the comparison. The default was Sonnet, which costs about three times as much as Haiku, while the other two providers run small fast models. The default was switched to Haiku, and the user agreed to re-run with it.
- Langfuse publishing works on the local v4 server. The legacy `dataset-run-items` endpoint accepted the writes, so the earlier uncertainty is resolved.
- The judge has no progress output, so a run looked stuck while it was grading. A notifier was added afterwards.

## Part 4: Journey since the baseline

Status key: **Committed** means in `28ae2f3`. **Working tree** means uncommitted. **Planned** means proposed but not implemented.

| When (IST) | Change | Where | Status |
| --- | --- | --- | --- |
| Dec 1, about 1:17 AM | Anthropic default switched from Sonnet 4.5 to Haiku 4.5. This also changes the dashboard default for that provider. | `src/lib/llm/catalog.ts` | Committed (`28ae2f3`). Only `src/` change since the baseline. |
| Dec 1, 1:43 AM | Judge default switched to `deepseek/deepseek-v4-flash`. Baseline was still judged by Grok. | `evals/retrieval/runner/judge.ts` | Committed |
| Dec 1, 1:43 AM | Grading progress notifier: a per-case line, plus a 15-second heartbeat while judging. | `evals/retrieval/run.ts` | Committed. Not yet verified in a full run. |
| Dec 1, 1:43 AM | HTML report with latency cells colour-coded against p50 ≤ 3 s and p95 ≤ 6 s | `evals/retrieval/report/html.ts`, `report.html` | Committed |
| Dec 1, about 1:50 AM | Groundedness 1.0.0 to 1.1.0: turns with no retrieval are skipped | `evals/retrieval/evaluators/groundedness.ts` | Committed |
| Dec 1, about 2:13 AM | RCA written and saved under `evals/results/` | `evals/results/rca-20261201-010233-7400a4a.md` | Committed |
| Dec 1, after 12:42 PM | Judge output cap raised from 2,048 to 8,192 tokens, after DeepSeek returned empty replies on reasoning | `evals/retrieval/runner/judge.ts` | Working tree |
| Dec 1, after 12:42 PM | Groundedness 1.1.0 to 1.2.0. Tighter claim rules: one fact per claim, skip statements that the assistant cannot confirm, and count a claim as supported only when a sentence in the chunks states the same fact with the same scope. | `evals/retrieval/evaluators/groundedness.ts` | Working tree. No full run yet. |
| Dec 1, after 12:42 PM | DeepSeek-versus-Grok re-grade script (`judge-compare.ts`) | `evals/retrieval/judge-compare.ts` | Removed from the working tree before this log was written. Results are summarized in Part 3, section 6. |
| Dec 1, after 2:11 AM | Plan to fix the chunk cap and the abstention and required-fact evaluators | RCA sections 9 and 10 | Planned. Not started. |
| Not started | Show chunk truncation and fact visibility in the report | RCA section 9 | Planned |
| Not started | Separate faithfulness from answer relevance in the metrics | RCA section 5 | Planned |
| Not started | Latency breakdown per stage (first model call, embedding, tool, second model call, send) in the report | Part 3, section 5 | Proposed |
| Not started | Run at 3 or more repeats | RCA section 9 | Planned |

## Current state (2026-12-01, 12:55 PM IST)

| Item | State |
| --- | --- |
| Judge default | `deepseek/deepseek-v4-flash`. Committed. Not yet validated on a full run. |
| Judge output cap | 8,192 tokens (working tree) |
| Groundedness | 1.2.0 (working tree). Not yet run. |
| Anthropic default | `anthropic/claude-haiku-4.5` (committed) |
| Chunk cap | 1,200 characters (unchanged) |
| Abstention and required-fact evaluators | Unchanged |
| Latest pointer | `evals/results/latest` points to `20261201-010134-7400a4a`, which holds the full baseline |

## Known issues in the artifacts

1. **Duplicate baseline folders.** The baseline's report and results appear in two folders, `20261201-010134-7400a4a` and `20261201-013130-7400a4a`. Their contents match. The run ID inside the files is `20261201-010233-7400a4a`, which is the run-start timestamp. The folder name is the write time.
2. **Missing path in the RCA.** The RCA cites `evals/results/20261201-010233-7400a4a/`, which does not exist. Use one of the two folders above.
3. **No token usage in results.** Per-run cost cannot be recomputed from `results.json`.
4. **Judge and Anthropic model changed after the baseline.** A new run will not be comparable to the baseline on those two points unless it is run with `--providers anthropic=anthropic/claude-sonnet-4.5` and `EVAL_JUDGE_MODEL=x-ai/grok-4.6`.

## Next iteration

Recommended order, taken from the RCA and the discussion above:

1. Decide whether DeepSeek stays as the judge. Run the 1.2.0 groundedness prompt on the existing 59 judged turns, and hand-check about 10 verdicts.
2. Raise or remove the 1,200-character cap and re-run. Expect the financing and vehicle failures to change.
3. Fix the abstention acknowledgment list and the required-fact matching, then re-run.
4. Record chunk truncation and fact visibility in the harness, so the report shows these directly.
5. Decide what the complaint case should expect, then update the handover and KB skill text and the system prompt. Use a new migration or the config page.
6. Re-run with 3 or more repeats, with Haiku for Anthropic, and keep the dataset hash unchanged so results are comparable.
7. Tidy the duplicate baseline folders and make the RCA's path point at a folder that exists.

## Chats referenced

- [Build the retrieval eval suite](51c015e0-1e65-4273-82f5-3dc58da5920d): design, plan, subagent build, dataset review
- [Setup walkthrough and first run](fb2ddf8e-c35e-4255-8a2a-0a84330e9b20): setup questions, cost, smoke run, baseline run, Haiku switch
- [HTML report and DeepSeek judge](062945af-28f8-4794-86f0-d6617a2c8a55): HTML report, judge switch, notifier, DeepSeek comparison
- [Improvement suggestions and RCA](b26b419b-5e70-45f8-a4fa-7718cd533544): recommendations, RCA, plan for the next fixes
- [Latency breakdown from the report](931a0cec-4440-4fac-8a78-9bed3ce99d06): latency causes and Langfuse trace breakdown
