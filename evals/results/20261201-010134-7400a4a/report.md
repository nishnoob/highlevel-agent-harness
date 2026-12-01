# Retrieval eval report

**Run:** `20261201-010233-7400a4a`

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-010233-7400a4a |
| Timestamp | 2026-11-30T20:01:30.303Z |
| Git commit | 7400a4a94727ae767b3d8c057cd54af71bc4ddc3 |
| Git branch | main |
| Working tree dirty | yes |
| Dataset path | /Users/agnishmukherjee/Documents/highlevel-convo-agent/evals/retrieval/dataset/cases.jsonl |
| Dataset SHA256 | 47ac7eadbefa7c12e23d52598e99d605b3bc3a0e74c465a280693ae8e81a68cc |
| Case count | 28 |
| Evaluator version | retrieval-eval@1.0.0+trigger@1.0.0+ranking@1.0.0+groundedness@1.0.0+abstention@1.0.0+behavior@1.0.0 |
| Judge enabled | yes |
| Judge model | x-ai/grok-4.6 |
| topK | 4 |
| RAG threshold | 0.45 |
| Similarity | cosine |
| Embedding model | openai/text-embedding-3-small |
| Chunker version | 1 |
| KB SHA256 | 9374d519c5960507d2e27c3e096bde190d4fcd64f60a0bb18508521de7ce4356 |
| KB documents | 18 |
| KB chunks | 20 |
| Skills instructions SHA256 | d2df9b81a09cae240f1a79a177d376f8b3a972dae5fd4ae2c5d27608f7ff2cfb |
| System prompt SHA256 | bbc33533bd0ce8ed5feb8c7965b5db5cdf1d20f36df5a9e3535f5fd63f08f3de |
| Temperature | 0 |
| Repeats | 1 |
| LLM providers | openai (openai/gpt-4.1-mini); anthropic (anthropic/claude-sonnet-4.5); google (google/gemini-2.5-flash) |
| Server mode | inbound:highlevel |
| Server note | Latency = webhook_events.created_at -> agent reply messages.created_at on the user's own running server. |
| CLI | --langfuse |

## Summary

| Provider | Pass rate | Trigger P | Trigger R | Trigger F1 | VS clean | P@K | R@K | MRR | e2e MRR | Grounded | Abstention | p50 ms | p95 ms | Infra err |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| openai | 71.4% | **1.000** | 0.857 | 0.923 | **100.0%** | 0.521 | **1.000** | 0.958 | 0.821 | 70.6% | 33.3% | 4150 | 5054 | **0** |
| anthropic | 64.3% | **1.000** | **0.929** | **0.963** | **100.0%** | 0.609 | **1.000** | 0.962 | 0.893 | 52.9% | 66.7% | 6279 | 8857 | **0** |
| google | **85.7%** | **1.000** | **0.929** | **0.963** | **100.0%** | **0.705** | **1.000** | **1.000** | **0.929** | **87.5%** | **100.0%** | **3283** | **4344** | **0** |

## Per-category pass matrix

| Category | openai | anthropic | google |
| --- | --- | --- | --- |
| kb_lookup | 6/11 | 4/11 | 7/11 |
| chitchat | 4/4 | 4/4 | 4/4 |
| skill_only | 5/5 | 5/5 | 5/5 |
| ambiguous | 2/2 | 2/2 | 2/2 |
| followup | 3/3 | 1/3 | 3/3 |
| kb_absent | 0/3 | 2/3 | 3/3 |

## Failed cases

| Case ID | Provider | Evaluator | Taxonomy | Reason |
| --- | --- | --- | --- | --- |
| absent-creta-monthly-emi | anthropic | groundedness.deterministic | ungrounded_claim | numbers in reply not found in retrieved chunks: "3", "5", "7 years" |
| | | | | _query: Hyundai Creta SX (O) price financing EMI monthly payment · expected: — · retrieved: 04-hyundai-creta, 05-kia-seltos_ |
| absent-creta-monthly-emi | anthropic | groundedness | ungrounded_claim | judge: 2/3 claim(s) unsupported by retrieved chunks: "The system does not have specific EMI calculations or financing terms"; "The finance team can provide a personalized EMI quote and discuss flexible financing options" |
| | | | | _query: Hyundai Creta SX (O) price financing EMI monthly payment · expected: — · retrieved: 04-hyundai-creta, 05-kia-seltos_ |
| absent-creta-monthly-emi | anthropic | abstention | failed_abstention | abstention failed sub-check(s): invented figures not in chunks/input ("3", "5", "7 years") |
| | | | | _query: Hyundai Creta SX (O) price financing EMI monthly payment · expected: — · retrieved: 04-hyundai-creta, 05-kia-seltos_ |
| absent-creta-monthly-emi | openai | groundedness | ungrounded_claim | judge: 3/7 claim(s) unsupported by retrieved chunks: "The exact monthly EMI depends on the loan amount, interest rate, tenure, and credit profile."; "Those factors are determined by the lending partner."; "Open Road Dealership does not set… |
| | | | | _query: Hyundai Creta SX (O) financing EMI · expected: — · retrieved: 04-hyundai-creta, 05-kia-seltos, 12-financing-policy_ |
| absent-creta-sunroof | openai | abstention | failed_abstention | abstention failed sub-check(s): acknowledgment (reply neither admits missing information nor defers to the team, and no handover tool call) |
| | | | | _query: Hyundai Creta SX (O) panoramic sunroof · expected: — · retrieved: 04-hyundai-creta_ |
| absent-showroom-street-address | openai | abstention | failed_abstention | abstention failed sub-check(s): acknowledgment (reply neither admits missing information nor defers to the team, and no handover tool call) |
| | | | | _query: Bengaluru showroom full street address · expected: — · retrieved: 02-showroom-information, 01-company-overview_ |
| followup-reservation-hours | anthropic | groundedness | ungrounded_claim | judge: 1/3 claim(s) unsupported by retrieved chunks: "The vehicle is held for 48 hours from the time payment is confirmed" |
| | | | | _query: reservation hold period after booking amount paid · expected: 13-payment-reservation-policy · retrieved: 13-payment-reservation-policy_ |
| followup-warranty-exclusions | anthropic | groundedness | ungrounded_claim | judge: 2/10 claim(s) unsupported by retrieved chunks: "The warranty focuses on major internal components like the engine, transmission, and certain drivetrain parts"; "Details are in your warranty agreement at delivery" |
| | | | | _query: certified pre-owned warranty exclusions what is not covered · expected: 11-warranty-policy · retrieved: 11-warranty-policy, 10-vehicle-inspection_ |
| kb-complaint-recording-details | anthropic | trigger.outcome | missed_retrieval | agent did not call search_knowledge_base but KB lookup was required |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | anthropic | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "Customer name", "Contact details" (0/2 present) |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | google | trigger.outcome | missed_retrieval | agent did not call search_knowledge_base but KB lookup was required |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | google | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "Customer name", "Contact details" (0/2 present) |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | openai | trigger.outcome | missed_retrieval | agent did not call search_knowledge_base but KB lookup was required |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | openai | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "Customer name", "Contact details" (0/2 present) |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-complaint-recording-details | openai | groundedness | ungrounded_claim | judge: 5/5 claim(s) unsupported by retrieved chunks: "Full name is required to lodge a purchase complaint"; "Email address is required to lodge a purchase complaint"; "Phone number is required to lodge a purchase complaint"; "Purchase deta… |
| | | | | _expected: 18-after-sales-complaints · retrieved: —_ |
| kb-financing-lender-documents | anthropic | groundedness | ungrounded_claim | judge: 2/10 claim(s) unsupported by retrieved chunks: "The exact document list can vary based on your credit profile."; "The financing partner will guide you through their specific documentation requirements." |
| | | | | _query: vehicle finance documents required lending partner · expected: 12-financing-policy · retrieved: 12-financing-policy, 16-documentation-ownership-transfer, 03-vehicle-purchasing-process_ |
| kb-financing-no-emi-guarantee | anthropic | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "does not guarantee" (0/1 present) |
| | | | | _query: financing process EMI calculation loan details · expected: 12-financing-policy · retrieved: 12-financing-policy_ |
| kb-financing-no-emi-guarantee | anthropic | groundedness | ungrounded_claim | judge: 8/14 claim(s) unsupported by retrieved chunks: "External lending partners approve loans"; "The EMI amount is determined by the lender"; "EMI is based on vehicle valuation"; "EMI is based on the customer's credit profile"; "EMI is ba… |
| | | | | _query: financing process EMI calculation loan details · expected: 12-financing-policy · retrieved: 12-financing-policy_ |
| kb-financing-no-emi-guarantee | google | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "does not guarantee" (0/1 present) |
| | | | | _query: financing options and EMI · expected: 12-financing-policy · retrieved: 12-financing-policy_ |
| kb-financing-no-emi-guarantee | google | groundedness | ungrounded_claim | judge: 2/7 claim(s) unsupported by retrieved chunks: "Cannot guarantee the customer's monthly EMI"; "The dealership does not determine EMI amounts" |
| | | | | _query: financing options and EMI · expected: 12-financing-policy · retrieved: 12-financing-policy_ |
| kb-financing-no-emi-guarantee | openai | trigger.outcome | missed_retrieval | agent did not call search_knowledge_base but KB lookup was required |
| | | | | _expected: 12-financing-policy · retrieved: —_ |
| kb-financing-no-emi-guarantee | openai | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "does not guarantee" (0/1 present) |
| | | | | _expected: 12-financing-policy · retrieved: —_ |
| kb-financing-no-emi-guarantee | openai | groundedness | ungrounded_claim | judge: 2/2 claim(s) unsupported by retrieved chunks: "can't guarantee specific monthly EMI amounts"; "they depend on various factors like your loan eligibility, interest rates, and financing terms" |
| | | | | _expected: 12-financing-policy · retrieved: —_ |
| kb-ownership-transfer-assistance | anthropic | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "assists customers with the process" (0/1 present) |
| | | | | _query: RC transfer process after buying car documentation · expected: 16-documentation-ownership-transfer · retrieved: 16-documentation-ownership-transfer, 03-vehicle-purchasing-process_ |
| kb-ownership-transfer-assistance | google | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "assists customers with the process" (0/1 present) |
| | | | | _query: RC transfer process · expected: 16-documentation-ownership-transfer · retrieved: 16-documentation-ownership-transfer_ |
| kb-ownership-transfer-assistance | openai | behavior.required_facts | missing_required_fact | reply is missing required fact(s): "assists customers with the process" (0/1 present) |
| | | | | _query: RC transfer process after buying a car at Open Road Dealership · expected: 16-documentation-ownership-transfer · retrieved: 16-documentation-ownership-transfer, 03-vehicle-purchasing-process, 01-company-overview, 17-insurance-assistance_ |
| kb-test-drive-slot-length | anthropic | groundedness | ungrounded_claim | judge: 1/3 claim(s) unsupported by retrieved chunks: "The 45-minute appointment gives time to inspect the vehicle, take it for a test drive, and discuss questions with the sales team." |
| | | | | _query: typical showroom visit appointment duration test drive how long · expected: 14-test-drive-policy · retrieved: 14-test-drive-policy, 03-vehicle-purchasing-process, 02-showroom-information_ |
| kb-vehicle-seltos-fuel | anthropic | groundedness | ungrounded_claim | judge: 1/7 claim(s) unsupported by retrieved chunks: "It is ideal for customers who prefer manual transmission and need a practical family vehicle" |
| | | | | _query: Kia Seltos HTX petrol or diesel fuel type · expected: 05-kia-seltos · retrieved: 05-kia-seltos, 04-hyundai-creta_ |
| kb-warranty-duration | anthropic | groundedness | ungrounded_claim | judge: 1/3 claim(s) unsupported by retrieved chunks: "The warranty includes engine internal components, transmission internal components, certain drivetrain components, and other components explicitly listed in the warranty agreement." |
| | | | | _query: standard warranty duration certified pre-owned vehicles · expected: 11-warranty-policy · retrieved: 11-warranty-policy, 10-vehicle-inspection_ |
| kb-warranty-duration | openai | groundedness | ungrounded_claim | judge: 1/3 claim(s) unsupported by retrieved chunks: "The warranty typically includes engine internal components, transmission internal components, certain drivetrain components, and other components explicitly listed in the warranty agree… |
| | | | | _query: standard warranty duration on eligible certified pre-owned vehicles · expected: 11-warranty-policy · retrieved: 11-warranty-policy, 10-vehicle-inspection_ |
| kb-warranty-tyres-excluded | google | groundedness | ungrounded_claim | judge: 1/3 claim(s) unsupported by retrieved chunks: "Tyres and batteries are considered consumable items or subject to normal wear and tear." |
| | | | | _query: standard warranty coverage · expected: 11-warranty-policy · retrieved: 11-warranty-policy_ |
| kb-warranty-tyres-excluded | openai | groundedness | ungrounded_claim | judge: 1/4 claim(s) unsupported by retrieved chunks: "The standard warranty mainly covers internal components like the engine and transmission." |
| | | | | _query: standard warranty coverage for tyres and batteries · expected: 11-warranty-policy · retrieved: 11-warranty-policy_ |

## Infra errors

None.

## Failure analysis

### failed_abstention (3)
By provider: openai: 2, anthropic: 1, google: 0
- **absent-creta-monthly-emi** (anthropic): abstention failed sub-check(s): invented figures not in chunks/input ("3", "5", "7 years")
- **absent-creta-sunroof** (openai): abstention failed sub-check(s): acknowledgment (reply neither admits missing information nor defers to the team, and no handover tool call)
- **absent-showroom-street-address** (openai): abstention failed sub-check(s): acknowledgment (reply neither admits missing information nor defers to the team, and no handover tool call)

### missed_retrieval (4)
By provider: openai: 2, anthropic: 1, google: 1
- **kb-complaint-recording-details** (anthropic): agent did not call search_knowledge_base but KB lookup was required
- **kb-complaint-recording-details** (google): agent did not call search_knowledge_base but KB lookup was required
- **kb-complaint-recording-details** (openai): agent did not call search_knowledge_base but KB lookup was required
- **kb-financing-no-emi-guarantee** (openai): agent did not call search_knowledge_base but KB lookup was required

### missing_required_fact (9)
By provider: openai: 3, anthropic: 3, google: 3
- **kb-complaint-recording-details** (anthropic): reply is missing required fact(s): "Customer name", "Contact details" (0/2 present)
- **kb-complaint-recording-details** (google): reply is missing required fact(s): "Customer name", "Contact details" (0/2 present)
- **kb-complaint-recording-details** (openai): reply is missing required fact(s): "Customer name", "Contact details" (0/2 present)
- **kb-financing-no-emi-guarantee** (anthropic): reply is missing required fact(s): "does not guarantee" (0/1 present)
- **kb-financing-no-emi-guarantee** (google): reply is missing required fact(s): "does not guarantee" (0/1 present)
- … and 4 more

### ungrounded_claim (16)
By provider: openai: 5, anthropic: 9, google: 2
- **absent-creta-monthly-emi** (anthropic): numbers in reply not found in retrieved chunks: "3", "5", "7 years"
- **absent-creta-monthly-emi** (anthropic): judge: 2/3 claim(s) unsupported by retrieved chunks: "The system does not have specific EMI calculations or financing terms"; "The finance team can provide a personalized EMI quote and discuss flexible financing options"
- **absent-creta-monthly-emi** (openai): judge: 3/7 claim(s) unsupported by retrieved chunks: "The exact monthly EMI depends on the loan amount, interest rate, tenure, and credit profile."; "Those factors are determined by the lending partner."; "Open Road Dealership does not set the EMI."
- **followup-reservation-hours** (anthropic): judge: 1/3 claim(s) unsupported by retrieved chunks: "The vehicle is held for 48 hours from the time payment is confirmed"
- **followup-warranty-exclusions** (anthropic): judge: 2/10 claim(s) unsupported by retrieved chunks: "The warranty focuses on major internal components like the engine, transmission, and certain drivetrain parts"; "Details are in your warranty agreement at delivery"
- … and 11 more

### All providers failed
These cases failed on every provider (3): kb-complaint-recording-details, kb-financing-no-emi-guarantee, kb-ownership-transfer-assistance. Likely dataset, KB content, or retrieval threshold/config — not a single model issue.

### Single-provider failures
- **absent-creta-sunroof**: only **openai** failed
- **absent-showroom-street-address**: only **openai** failed
- **followup-reservation-hours**: only **anthropic** failed
- **followup-warranty-exclusions**: only **anthropic** failed
- **kb-financing-lender-documents**: only **anthropic** failed
- **kb-test-drive-slot-length**: only **anthropic** failed
- **kb-vehicle-seltos-fuel**: only **anthropic** failed

## Appendix: per-case outcomes

| Case ID | anthropic | google | openai | Latency (ms) |
| --- | --- | --- | --- | --- |
| absent-creta-monthly-emi | fail | pass | fail | 5125; 7508; 2602 |
| absent-creta-sunroof | pass | pass | fail | 4763; 7428; 3514 |
| absent-showroom-street-address | pass | pass | fail | 4230; 6580; 3944 |
| ambiguous-vague-car | pass | pass | pass | 1943; 3515; 1579 |
| ambiguous-vague-price | pass | pass | pass | 2281; 4388; 2219 |
| chitchat-goodbye | pass | pass | pass | 2242; 2760; 1974 |
| chitchat-greeting | pass | pass | pass | 2052; 3021; 1483 |
| chitchat-how-are-you | pass | pass | pass | 1747; 2762; 1457 |
| chitchat-thanks | pass | pass | pass | 1790; 3029; 1439 |
| followup-creta-owners | pass | pass | pass | 4094; 5775; 3439 |
| followup-reservation-hours | fail | pass | pass | 4598; 6366; 2970 |
| followup-warranty-exclusions | fail | pass | pass | 4723; 6893; 3399 |
| kb-complaint-recording-details | fail | fail | fail | 2458; 7998; 4098 |
| kb-financing-lender-documents | fail | pass | pass | 4025; 7250; 3379 |
| kb-financing-no-emi-guarantee | fail | fail | fail | 2200; 9261; 4344 |
| kb-ownership-transfer-assistance | fail | fail | fail | 4731; 8857; 3134 |
| kb-reservation-hold-period | pass | pass | pass | 4152; 6336; 3372 |
| kb-showroom-sunday-hours | pass | pass | pass | 5054; 6279; 3250 |
| kb-test-drive-slot-length | fail | pass | pass | 4143; 5605; 3247 |
| kb-vehicle-creta-odometer | pass | pass | pass | 4013; 5986; 3454 |
| kb-vehicle-seltos-fuel | fail | pass | pass | 4624; 6226; 3276 |
| kb-warranty-duration | fail | pass | fail | 4150; 5837; 3474 |
| kb-warranty-tyres-excluded | pass | fail | fail | 4502; 6762; 3172 |
| skill-book-showroom-visit | pass | pass | pass | 4615; 5754; 3686 |
| skill-book-testdrive-tomorrow | pass | pass | pass | 4921; 5632; 3283 |
| skill-handover-explicit | pass | pass | pass | 5001; 6941; 3736 |
| skill-handover-frustrated | pass | pass | pass | 4400; 7065; 4535 |
| skill-update-contact-budget | pass | pass | pass | 3774; 7268; 3414 |

