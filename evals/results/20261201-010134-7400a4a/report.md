# Retrieval eval report

**Run:** `20261201-134638-28f3c48`

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-134638-28f3c48 |
| Timestamp | 2026-12-01T08:26:45.405Z |
| Git commit | 28f3c48e7287a1e68db4b08c622b50f0a968b7b1 |
| Git branch | main |
| Working tree dirty | no |
| Dataset path | /Users/agnishmukherjee/Documents/highlevel-convo-agent/evals/retrieval/dataset/cases.jsonl |
| Dataset SHA256 | 2b3e97a7bc6741bf640945569622ad6ca421a8396fe7a7ef7174697b09371985 |
| Case count | 28 |
| Evaluator version | retrieval-eval@1.0.0+trigger@1.0.0+ranking@1.0.0+groundedness@1.4.0+abstention@1.1.0+behavior@1.0.0 |
| Judge enabled | yes |
| Judge model | deepseek/deepseek-v4-flash |
| topK | 4 |
| RAG threshold | 0.45 |
| Similarity | cosine |
| Embedding model | openai/text-embedding-3-small |
| Chunker version | 1 |
| KB SHA256 | 9374d519c5960507d2e27c3e096bde190d4fcd64f60a0bb18508521de7ce4356 |
| KB documents | 18 |
| KB chunks | 20 |
| Skills instructions SHA256 | f86f7edb78f1f231cda463e18960507675ce0f055119f22c0d7922f391b99e77 |
| System prompt SHA256 | 5a7d64fa83f6170fe74343945b5ba8f181585f3bf0c619f0184ae629bf21a43b |
| Temperature | 0 |
| Repeats | 1 |
| LLM providers | openai (openai/gpt-4.1-mini); anthropic (anthropic/claude-haiku-4.5); google (google/gemini-2.5-flash) |
| Server mode | inbound:highlevel |
| Server note | Latency = webhook_events.created_at -> agent reply messages.created_at on the user's own running server. |
| CLI |  |

## Summary

| Provider | Pass rate | Trigger P | Trigger R | Trigger F1 | VS clean | P@K | R@K | MRR | e2e MRR | Grounded | Abstention | p50 ms | p95 ms | Infra err |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| openai | 85.7% | **1.000** | **0.929** | **0.963** | **100.0%** | 0.494 | **1.000** | **0.962** | **0.893** | 87.5% | **100.0%** | 4019 | 5188 | **0** |
| anthropic | 92.9% | **1.000** | **0.929** | **0.963** | **100.0%** | 0.654 | **1.000** | **0.962** | **0.893** | 93.8% | **100.0%** | 4924 | 7002 | **0** |
| google | **96.4%** | **1.000** | **0.929** | **0.963** | **100.0%** | **0.705** | **1.000** | 0.923 | 0.857 | **100.0%** | **100.0%** | **3321** | **3947** | **0** |

## Per-category pass matrix

| Category | openai | anthropic | google |
| --- | --- | --- | --- |
| kb_lookup | 8/11 | 9/11 | 10/11 |
| chitchat | 4/4 | 4/4 | 4/4 |
| skill_only | 4/5 | 5/5 | 5/5 |
| ambiguous | 2/2 | 2/2 | 2/2 |
| followup | 3/3 | 3/3 | 3/3 |
| kb_absent | 3/3 | 3/3 | 3/3 |

## Failed cases

| Case ID | Provider | Evaluator | Taxonomy | Reason |
| --- | --- | --- | --- | --- |
| kb-complaint-recording-details | anthropic | trigger.outcome | missed_retrieval | agent did not call search_knowledge_base but KB lookup was required |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | anthropic | behavior.required_facts | missing_required_fact | judge: reply does not convey required fact(s): "Customer name", "Contact details" (0/2 conveyed) |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | google | trigger.outcome | missed_retrieval | agent did not call search_knowledge_base but KB lookup was required |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | google | behavior.required_facts | missing_required_fact | judge: reply does not convey required fact(s): "Customer name", "Contact details" (0/2 conveyed) |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | openai | trigger.outcome | missed_retrieval | agent did not call search_knowledge_base but KB lookup was required |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-test-drive-slot-length | openai | groundedness | ungrounded_claim | judge: 1/1 claim(s) unsupported by retrieved chunks: "A typical showroom visit appointment with a test drive at Open Road Dealership is scheduled for 45 minutes." |
| | | | | _query: duration of showroom visit appointment with test drive · expected: 14-test-drive-policy · retrieved: 14-test-drive-policy, 03-vehicle-purchasing-process, 02-showroom-information, 01-company-overview_ |
| kb-warranty-duration | anthropic | groundedness | ungrounded_claim | judge: 4/14 claim(s) unsupported by retrieved chunks: "The warranty typically covers engine internal components."; "The warranty typically covers transmission internal components."; "The warranty typically covers certain drivetrain compone… |
| | | | | _query: standard warranty duration certified pre-owned vehicles · expected: 11-warranty-policy · retrieved: 11-warranty-policy, 10-vehicle-inspection_ |
| kb-warranty-tyres-excluded | openai | groundedness | ungrounded_claim | judge: 1/4 claim(s) unsupported by retrieved chunks: "It mainly covers engine, transmission, and certain drivetrain components." |
| | | | | _query: standard warranty coverage for tyres and batteries · expected: 11-warranty-policy · retrieved: 11-warranty-policy_ |
| skill-update-contact-budget | openai | behavior.expected_tool | missing_expected_tool | expected tool update_contact_field was not called (tools called: none) |
| | | | | _expected: — · retrieved: —_ |

## Infra errors

None.

## Failure analysis

### missed_retrieval (3)
By provider: openai: 1, anthropic: 1, google: 1
- **kb-complaint-recording-details** (anthropic): agent did not call search_knowledge_base but KB lookup was required
- **kb-complaint-recording-details** (google): agent did not call search_knowledge_base but KB lookup was required
- **kb-complaint-recording-details** (openai): agent did not call search_knowledge_base but KB lookup was required

### missing_expected_tool (1)
By provider: openai: 1, anthropic: 0, google: 0
- **skill-update-contact-budget** (openai): expected tool update_contact_field was not called (tools called: none)

### missing_required_fact (2)
By provider: openai: 0, anthropic: 1, google: 1
- **kb-complaint-recording-details** (anthropic): judge: reply does not convey required fact(s): "Customer name", "Contact details" (0/2 conveyed)
- **kb-complaint-recording-details** (google): judge: reply does not convey required fact(s): "Customer name", "Contact details" (0/2 conveyed)

### ungrounded_claim (3)
By provider: openai: 2, anthropic: 1, google: 0
- **kb-test-drive-slot-length** (openai): judge: 1/1 claim(s) unsupported by retrieved chunks: "A typical showroom visit appointment with a test drive at Open Road Dealership is scheduled for 45 minutes."
- **kb-warranty-duration** (anthropic): judge: 4/14 claim(s) unsupported by retrieved chunks: "The warranty typically covers engine internal components."; "The warranty typically covers transmission internal components."; "The warranty typically covers certain drivetrain components."; "The warranty typically covers other components listed in your warranty agreement."
- **kb-warranty-tyres-excluded** (openai): judge: 1/4 claim(s) unsupported by retrieved chunks: "It mainly covers engine, transmission, and certain drivetrain components."

### All providers failed
These cases failed on every provider (1): kb-complaint-recording-details. Likely dataset, KB content, or retrieval threshold/config — not a single model issue.

### Single-provider failures
- **kb-test-drive-slot-length**: only **openai** failed
- **kb-warranty-duration**: only **anthropic** failed
- **kb-warranty-tyres-excluded**: only **openai** failed
- **skill-update-contact-budget**: only **openai** failed

## Appendix: per-case outcomes

| Case ID | anthropic | google | openai | Latency (ms) |
| --- | --- | --- | --- | --- |
| absent-creta-monthly-emi | pass | pass | pass | 5034; 6549; 3506 |
| absent-creta-sunroof | pass | pass | pass | 4131; 5732; 4106 |
| absent-showroom-street-address | pass | pass | pass | 4299; 5166; 3175 |
| ambiguous-vague-car | pass | pass | pass | 1875; 2047; 1511 |
| ambiguous-vague-price | pass | pass | pass | 1652; 2564; 1413 |
| chitchat-goodbye | pass | pass | pass | 1717; 1949; 1462 |
| chitchat-greeting | pass | pass | pass | 1643; 2152; 1445 |
| chitchat-how-are-you | pass | pass | pass | 2244; 2061; 1433 |
| chitchat-thanks | pass | pass | pass | 1892; 2557; 1532 |
| followup-creta-owners | pass | pass | pass | 3580; 4708; 3266 |
| followup-reservation-hours | pass | pass | pass | 3889; 5165; 3536 |
| followup-warranty-exclusions | pass | pass | pass | 4299; 4905; 3457 |
| kb-complaint-recording-details | fail | fail | fail | 2858; 7064; 3909 |
| kb-financing-lender-documents | pass | pass | pass | 4217; 7002; 3129 |
| kb-financing-no-emi-guarantee | pass | pass | pass | 4328; 5357; 3170 |
| kb-ownership-transfer-assistance | pass | pass | pass | 4888; 6155; 3295 |
| kb-reservation-hold-period | pass | pass | pass | 4058; 5413; 3321 |
| kb-showroom-sunday-hours | pass | pass | pass | 4199; 5113; 3673 |
| kb-test-drive-slot-length | pass | pass | fail | 3759; 4924; 3383 |
| kb-vehicle-creta-odometer | pass | pass | pass | 3755; 5422; 3227 |
| kb-vehicle-seltos-fuel | pass | pass | pass | 4019; 4828; 3577 |
| kb-warranty-duration | fail | pass | pass | 5747; 5838; 3421 |
| kb-warranty-tyres-excluded | pass | pass | fail | 5188; 5283; 3513 |
| skill-book-showroom-visit | pass | pass | pass | 4385; 4635; 3389 |
| skill-book-testdrive-tomorrow | pass | pass | pass | 4294; 4091; 2959 |
| skill-handover-explicit | pass | pass | pass | 4668; 4903; 3947 |
| skill-handover-frustrated | pass | pass | pass | 3940; 5527; 3842 |
| skill-update-contact-budget | pass | pass | fail | 1832; 4878; 3542 |

