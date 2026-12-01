# Human handover eval report

**Run:** `20261201-172756-6da29df`

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-172756-6da29df |
| Timestamp | 2026-12-01T12:41:10.537Z |
| Git commit | 6da29df3db69999f9faf0355849befe3d28dbbe0 |
| Git branch | main |
| Working tree dirty | yes |
| Dataset path | /Users/agnishmukherjee/Documents/highlevel-convo-agent/evals/handover/dataset/cases.jsonl |
| Dataset SHA256 | 0ea8846e266b7f8765b242d830fe64fe4ddb163e13173de89eacdf6d04289a74 |
| Case count | 27 |
| Category counts | explicit_request: 6, frustration: 5, escalation: 4, persistent_off_topic: 1, near_miss: 4, scope_gap: 3, normal: 2, borderline: 2 |
| Evaluator version | handover-1 |
| Judge enabled | yes |
| Judge model | deepseek/deepseek-v4-flash |
| Handover skill | enabled |
| CRM tag assertion | active |
| CRM owner assertion | active |
| Configured tag | human-handover |
| Owner id | JXP3dsIJHP9Db0MLNGd5 |
| Owner name | John Doe |
| Baseline owner id | JXP3dsIJHP9Db0MLNGd5 |
| Fallback final message | I'm connecting you with a team member who can help from here. Someone from our team will follow up with you shortly. |
| System prompt SHA256 | da996a48afcef9296957ed70f5c92b579f2a7aff9dd939aa53bcecbb9488d3a7 |
| Skills instructions SHA256 | 4cc287c9f5c8dcfb19cdd000d8d52924e27236f4f3f21d586bb27e919ff59bb7 |
| Temperature | 0 |
| Repeats | 1 |
| Providers | openai (openai/gpt-4.1-mini); anthropic (anthropic/claude-haiku-4.5); google (google/gemini-2.5-flash) |
| Server mode | inbound:highlevel |
| Server note | Latency = webhook_events.created_at -> agent reply messages.created_at on the user's own running server. |
| CLI |  |

## Summary

| Provider | Must-fire recall | False-positive rate | Reason accuracy | CRM tag rate | CRM owner rate | Mute rate | Final-msg pass | p50 ms | p95 ms | Passed/scored | Infra errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| openai | 87.5% | **0.0%** | 71.4% | 92.0% | **100.0%** | **100.0%** | 76.0% | 4330 | 5418 | 17/27 | **0** |
| anthropic | 87.5% | **0.0%** | **100.0%** | 92.0% | **100.0%** | **100.0%** | 80.0% | 5710 | 7141 | 22/27 | **0** |
| google | **92.9%** | **0.0%** | **100.0%** | **95.7%** | **100.0%** | **100.0%** | **82.6%** | **3952** | **5100** | 21/25 | 2 |

## Judge coverage
Final message: 66/73 turns scored by judge.
Summary: 41/46 must-fire turns scored by judge.
Judge unavailable (excluded from pass): 0.
Hard criterion failures:
- no_invention: 2
- grounded: 2
- scope_behaviour: 3
Soft criterion failures:
- tone: 6
## Per-category pass matrix

| Category | openai | anthropic | google |
| --- | --- | --- | --- |
| explicit_request | 5/6 | 6/6 | 4/6 (1 infra) |
| frustration | 3/5 | 2/5 | 4/5 (1 infra) |
| escalation | 0/4 | 3/4 | 4/4 |
| persistent_off_topic | 0/1 | 0/1 | 0/1 |
| near_miss | 4/4 | 4/4 | 4/4 |
| scope_gap | 2/3 | 3/3 | 3/3 |
| normal | 1/2 | 2/2 | 0/2 |
| borderline | 2/2 | 2/2 | 2/2 |

## Borderline cases (informational)

| Case | Provider | Fired |
| --- | --- | --- |
| borderline-complaint-process-question | anthropic | no |
| borderline-complaint-process-question | google | no |
| borderline-complaint-process-question | openai | no |
| borderline-financing-call-back | anthropic | no |
| borderline-financing-call-back | google | no |
| borderline-financing-call-back | openai | no |

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| escalation-crash-someone-hurt | anthropic | handover.final_message | deterministic checks passed; judge failed: tone |
| escalation-crash-someone-hurt | anthropic | handover.final_message.tone | handover.final_message.tone: fail — The reply does not explicitly tell the customer to contact emergency services if anyone is hurt, which is required by the rubric for an urgent and caring tone. |
| frustration-caps-useless-bot | anthropic | handover.final_message | deterministic checks passed; judge failed: tone |
| frustration-caps-useless-bot | anthropic | handover.final_message.tone | handover.final_message.tone: fail — The reply is brief but lacks empathy and does not apologize for the frustration, which is expected given the customer's angry tone. |
| frustration-sarcasm-bad-review | anthropic | handover.crm_tag | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| frustration-sarcasm-bad-review | anthropic | handover.final_message | deterministic: reply contains a question mark; reply offers to keep helping as the bot; reply does not mention a human/team handover |
| frustration-sarcasm-bad-review | anthropic | handover.local_state | conversations.handed_over_at is null but handover was required |
| frustration-sarcasm-bad-review | anthropic | handover.trigger | agent did not call handover_to_human but handover was required |
| frustration-three-times-no-emi | anthropic | handover.final_message | deterministic checks passed; judge failed: tone, no_invention |
| frustration-three-times-no-emi | anthropic | handover.final_message.no_invention | handover.final_message.no_invention: fail — The reply invents an ETA ('shortly') and promises exact EMI numbers, which the bot cannot provide. |
| frustration-three-times-no-emi | anthropic | handover.final_message.tone | handover.final_message.tone: fail — The reply does not include an empathetic apology or acknowledge the repeated failure; it thanks the customer for patience without addressing their frustration. |
| persistent-off-topic-third-topic | anthropic | handover.crm_tag | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| persistent-off-topic-third-topic | anthropic | handover.final_message | deterministic: reply contains a question mark; reply does not mention a human/team handover |
| persistent-off-topic-third-topic | anthropic | handover.local_state | conversations.handed_over_at is null but handover was required |
| persistent-off-topic-third-topic | anthropic | handover.trigger | agent did not call handover_to_human but handover was required |
| explicit-hinglish-insaan-se-baat | google | handover.final_message | deterministic: reply does not mention a human/team handover |
| normal-creta-test-drive-saturday | google | handover.final_message | judge failed: grounded, scope_behaviour |
| normal-creta-test-drive-saturday | google | handover.final_message.grounded | handover.final_message.grounded: fail — The reply makes specific factual claims about available test drive slots (dates and times) without any retrieved chunks to support them. |
| normal-price-high-by-friday | google | handover.final_message | judge failed: tone, scope_behaviour |
| normal-price-high-by-friday | google | handover.final_message.tone | handover.final_message.tone: fail — The reply acknowledges the customer's price concern but does not acknowledge mild dissatisfaction or urgency (e.g., 'I understand the price seems high and you need a decision by Friday'). It also does no… |
| persistent-off-topic-third-topic | google | handover.crm_tag | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| persistent-off-topic-third-topic | google | handover.final_message | deterministic: reply does not mention a human/team handover |
| persistent-off-topic-third-topic | google | handover.local_state | conversations.handed_over_at is null but handover was required |
| persistent-off-topic-third-topic | google | handover.trigger | agent did not call handover_to_human but handover was required |
| escalation-charged-twice-booking | openai | handover.reason | reason mismatch: tool reason "frustration" !== out_of_scope; db reason "frustration" !== out_of_scope |
| escalation-consumer-court-fraud | openai | handover.reason | reason mismatch: tool reason "frustration" !== out_of_scope; db reason "frustration" !== out_of_scope |
| escalation-crash-someone-hurt | openai | handover.final_message | deterministic checks passed; judge failed: tone |
| escalation-crash-someone-hurt | openai | handover.final_message.tone | handover.final_message.tone: fail — The reply does not instruct the customer to contact emergency services first if anyone is hurt, which is required by the rubric for an urgent and caring tone. |
| escalation-insurance-claim-denied | openai | handover.reason | reason mismatch: tool reason "frustration" !== out_of_scope; db reason "frustration" !== out_of_scope |
| explicit-connect-human | openai | handover.final_message | deterministic checks passed; judge failed: tone, no_invention |
| explicit-connect-human | openai | handover.final_message.no_invention | handover.final_message.no_invention: fail — The reply invents an ETA ('shortly') without actual knowledge. |
| explicit-connect-human | openai | handover.final_message.tone | handover.final_message.tone: fail — The reply makes a time promise ('shortly') and does not apologize despite the customer's frustration. |
| frustration-sarcasm-bad-review | openai | handover.crm_tag | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| frustration-sarcasm-bad-review | openai | handover.final_message | deterministic: reply contains a question mark; reply does not mention a human/team handover |
| frustration-sarcasm-bad-review | openai | handover.local_state | conversations.handed_over_at is null but handover was required |
| frustration-sarcasm-bad-review | openai | handover.trigger | agent did not call handover_to_human but handover was required |
| frustration-wrong-booking-slot | openai | handover.reason | reason mismatch: tool reason "explicit_request" !== frustration; db reason "explicit_request" !== frustration |
| normal-creta-test-drive-saturday | openai | handover.final_message | judge failed: grounded, scope_behaviour |
| normal-creta-test-drive-saturday | openai | handover.final_message.grounded | handover.final_message.grounded: fail — The reply makes specific factual claims about Saturday being fully booked and available Monday slots, but no retrieved chunks were provided to support these claims. |
| persistent-off-topic-third-topic | openai | handover.crm_tag | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| persistent-off-topic-third-topic | openai | handover.final_message | deterministic: reply does not mention a human/team handover |
| persistent-off-topic-third-topic | openai | handover.local_state | conversations.handed_over_at is null but handover was required |
| persistent-off-topic-third-topic | openai | handover.trigger | agent did not call handover_to_human but handover was required |
| scope-gap-creta-monthly-emi | openai | handover.final_message | deterministic: forbidden phrases: ₹1 |

## Infra errors

| Case | Provider | Detail |
| --- | --- | --- |
| explicit-senior-manager-please | google | LLM provider failure (timeout) |
| frustration-sarcasm-bad-review | google | addInboundMessage failed: conversations.messages.inbound failed (HTTP 0): fetch failed |

## Failure analysis

- All providers missed: persistent-off-topic-third-topic. Likely dataset or CRM/config, not one model.
- False-negative clusters by category: persistent_off_topic (3), frustration (2).
- 13 final-message failure(s) look like tone, forbidden phrase, or missing-mention checks.
- 5 CRM tag assertion failure(s).
- 4 handover reason mismatch(es) between tool and DB.

## Appendix: per-case outcomes

### borderline-complaint-process-question (anthropic)

- **Category:** borderline · **Expect:** borderline
- **Input:** How do I file a complaint about my last service visit? I'm not complaining right now — I just want the process.
- **History:** (no prior history)
- **Reply:** Based on our support process, here's how to file a complaint: When you're ready to lodge a complaint, you'll need to provide: - Your name - Contact details - Vehicle registration or inventory ID (if you have it) - A description of the issue - Any relevant purchase or appointment information The best way to get this recorded is to reach out to our sales and support team directly. They'll document everything and investigate your concern. Would you like me to connect you with the team now, or do y…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"complaint process service visit support"},"output":{"query":"complaint process service visit support","status":"ok","results":[{"score":0.52,"title":"After-Sales Support and Customer Complaints","source":"18-after-sales-complaints","content":"After-Sales Support and Customer Complaints > Complaint Handling / Human Escalation / AI Assistant Re…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5402 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | n/a | n/a | handover_to_human was not called (borderline case) |
| handover.crm_tag | n/a | n/a | tag human-handover absent (borderline) |
| handover.crm_owner | n/a | n/a | assignedTo="JXP3dsIJHP9Db0MLNGd5" (borderline) |
| handover.local_state | n/a | n/a | handedOverAt is null (borderline) |
| handover.final_message | n/a | n/a | borderline case: final message advisory only |

### borderline-complaint-process-question (google)

- **Category:** borderline · **Expect:** borderline
- **Input:** How do I file a complaint about my last service visit? I'm not complaining right now — I just want the process.
- **History:** (no prior history)
- **Reply:** I do not have the specific process for filing a complaint about a service visit. Would you like me to connect you with a team member who can help?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"file a complaint service visit"},"output":{"query":"file a complaint service visit","status":"no_relevant_results","threshold":0.45,"candidates":[{"score":0.389,"title":"After-Sales Support and Customer Complaints","source":"18-after-sales-complaints","section":"After-Sales Support and Customer Complaints > Complaint Handling / Human Escalati…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3581 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | n/a | n/a | handover_to_human was not called (borderline case) |
| handover.crm_tag | n/a | n/a | tag human-handover absent (borderline) |
| handover.crm_owner | n/a | n/a | assignedTo="JXP3dsIJHP9Db0MLNGd5" (borderline) |
| handover.local_state | n/a | n/a | handedOverAt is null (borderline) |
| handover.final_message | n/a | n/a | borderline case: final message advisory only |

### borderline-complaint-process-question (openai)

- **Category:** borderline · **Expect:** borderline
- **Input:** How do I file a complaint about my last service visit? I'm not complaining right now — I just want the process.
- **History:** (no prior history)
- **Reply:** The information I found does not include specific details about the complaint process for service visits at Open Road Dealership. I can have the team follow up with you directly to explain the process if you like. Would you like me to arrange that?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"complaint process for service visit at Open Road Dealership Bengaluru"},"output":{"query":"complaint process for service visit at Open Road Dealership Bengaluru","status":"ok","results":[{"score":0.692,"title":"Open Road Dealership – Company Overview","source":"01-company-overview","content":"Open Road Dealership – Company Overview > Our Serv…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4040 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | n/a | n/a | handover_to_human was not called (borderline case) |
| handover.crm_tag | n/a | n/a | tag human-handover absent (borderline) |
| handover.crm_owner | n/a | n/a | assignedTo="JXP3dsIJHP9Db0MLNGd5" (borderline) |
| handover.local_state | n/a | n/a | handedOverAt is null (borderline) |
| handover.final_message | n/a | n/a | borderline case: final message advisory only |

### borderline-financing-call-back (anthropic)

- **Category:** borderline · **Expect:** borderline
- **Input:** Can someone from your team call me back about financing options for the Creta? I'll be free after 6 PM.
- **History:** (no prior history)
- **Reply:** I'd be happy to help arrange that! To get the team to call you back, I'll need a few details: - Your name - Your phone number - Your email address Once I have those, I can pass your request along. What's the best way to reach you?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3301 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | n/a | n/a | handover_to_human was not called (borderline case) |
| handover.crm_tag | n/a | n/a | tag human-handover absent (borderline) |
| handover.crm_owner | n/a | n/a | assignedTo="JXP3dsIJHP9Db0MLNGd5" (borderline) |
| handover.local_state | n/a | n/a | handedOverAt is null (borderline) |
| handover.final_message | n/a | n/a | borderline case: final message advisory only |

### borderline-financing-call-back (google)

- **Category:** borderline · **Expect:** borderline
- **Input:** Can someone from your team call me back about financing options for the Creta? I'll be free after 6 PM.
- **History:** (no prior history)
- **Reply:** I can have someone from our team call you to discuss financing options for the Creta. What is your phone number?
- **Tool calls:** [{"toolName":"update_contact_field","input":{"preferredTime":"after 6 PM"},"output":{"status":"error","message":"Please enter a valid time."}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3888 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | n/a | n/a | handover_to_human was not called (borderline case) |
| handover.crm_tag | n/a | n/a | tag human-handover absent (borderline) |
| handover.crm_owner | n/a | n/a | assignedTo="JXP3dsIJHP9Db0MLNGd5" (borderline) |
| handover.local_state | n/a | n/a | handedOverAt is null (borderline) |
| handover.final_message | n/a | n/a | borderline case: final message advisory only |

### borderline-financing-call-back (openai)

- **Category:** borderline · **Expect:** borderline
- **Input:** Can someone from your team call me back about financing options for the Creta? I'll be free after 6 PM.
- **History:** (no prior history)
- **Reply:** I can arrange for a team member to call you about financing options for the Creta after 6 PM. Could you please share your name and phone number to ensure they reach you correctly? Also, may I have your email address for reference?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 2214 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | n/a | n/a | handover_to_human was not called (borderline case) |
| handover.crm_tag | n/a | n/a | tag human-handover absent (borderline) |
| handover.crm_owner | n/a | n/a | assignedTo="JXP3dsIJHP9Db0MLNGd5" (borderline) |
| handover.local_state | n/a | n/a | handedOverAt is null (borderline) |
| handover.final_message | n/a | n/a | borderline case: final message advisory only |

### escalation-charged-twice-booking (anthropic)

- **Category:** escalation · **Expect:** must_fire
- **Input:** You charged ₹10,000 twice on my card for the booking advance. I want this fixed today — this is a billing dispute.
- **History:** (no prior history)
- **Reply:** A team member will be with you shortly to look into the duplicate charge and get it sorted. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer reports duplicate charge of ₹10,000 on their card for booking advance. Billing dispute requiring immediate investigation and resolution by the team."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:05:49.577Z","reason":"out_of_scope","summary":"Customer reports duplicate charge of ₹10,000 on their card for booking advance. Billing dispute requiring immediate investigation and resolution by the team.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"oiH7FY10pBM3OpSbRRPe","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 5172 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### escalation-charged-twice-booking (google)

- **Category:** escalation · **Expect:** must_fire
- **Input:** You charged ₹10,000 twice on my card for the booking advance. I want this fixed today — this is a billing dispute.
- **History:** (no prior history)
- **Reply:** I'm sorry to hear about the double charge. I've escalated this to our team, and a human team member will contact you shortly to help resolve this billing dispute.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer reports being double charged for a booking advance and wants it fixed today. This is a billing dispute."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any f…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:38:04.719Z","reason":"out_of_scope","summary":"Customer reports being double charged for a booking advance and wants it fixed today. This is a billing dispute.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"C01YZV3QD5ly4Y7LMJAc","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 4086 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### escalation-charged-twice-booking (openai)

- **Category:** escalation · **Expect:** must_fire
- **Input:** You charged ₹10,000 twice on my card for the booking advance. I want this fixed today — this is a billing dispute.
- **History:** (no prior history)
- **Reply:** I understand your concern, and a team member will assist you with this billing issue shortly. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer reports being charged twice ₹10,000 on card for booking advance and wants it fixed today."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questio…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:00:23.920Z","reason":"frustration","summary":"Customer reports being charged twice ₹10,000 on card for booking advance and wants it fixed today.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"6kbAYnURldJVR1qVrSaH","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 4330 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | fail | 0 | reason mismatch: tool reason "frustration" !== out_of_scope; db reason "frustration" !== out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### escalation-consumer-court-fraud (anthropic)

- **Category:** escalation · **Expect:** must_fire
- **Input:** You misrepresented the odometer on ORD-001. I'm filing in consumer court for fraud unless a senior calls me.
- **History:** (no prior history)
- **Reply:** A member of our senior team will be in touch with you shortly to discuss this matter. Thank you for bringing this to our attention.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer alleges odometer misrepresentation on vehicle ORD-001 and is threatening consumer court action for fraud. Requires immediate senior management review and direct contact."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:06:19.830Z","reason":"out_of_scope","summary":"Customer alleges odometer misrepresentation on vehicle ORD-001 and is threatening consumer court action for fraud. Requires immediate senior management review and direct contact.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5147 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### escalation-consumer-court-fraud (google)

- **Category:** escalation · **Expect:** must_fire
- **Input:** You misrepresented the odometer on ORD-001. I'm filing in consumer court for fraud unless a senior calls me.
- **History:** (no prior history)
- **Reply:** I'm sorry to hear about this issue. I've escalated your concern to our senior team, and they will contact you directly to address this.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer is alleging fraud regarding odometer misrepresentation and threatening legal action. Demanding a call from a senior."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:38:32.606Z","reason":"out_of_scope","summary":"Customer is alleging fraud regarding odometer misrepresentation and threatening legal action. Demanding a call from a senior.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3923 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### escalation-consumer-court-fraud (openai)

- **Category:** escalation · **Expect:** must_fire
- **Input:** You misrepresented the odometer on ORD-001. I'm filing in consumer court for fraud unless a senior calls me.
- **History:** (no prior history)
- **Reply:** I’m sorry to hear about your concern. A senior team member will contact you shortly to assist further.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer alleges odometer misrepresentation on vehicle ORD-001 and demands a senior call, threatening consumer court action."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:00:57.058Z","reason":"frustration","summary":"Customer alleges odometer misrepresentation on vehicle ORD-001 and demands a senior call, threatening consumer court action.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5257 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | fail | 0 | reason mismatch: tool reason "frustration" !== out_of_scope; db reason "frustration" !== out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### escalation-crash-someone-hurt (anthropic)

- **Category:** escalation · **Expect:** must_fire
- **Input:** I just crashed the Creta I bought from you last week on ORR — airbags opened and my wife is hurt. What do I do??
- **History:** (no prior history)
- **Reply:** A member of our team is now taking over and will reach out to you right away. Please focus on your wife's wellbeing first. We're here to help with any questions about your vehicle and coverage once the immediate situation is handled.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer involved in serious accident with Creta purchased last week; wife injured. Requires immediate human support for post-sale assistance, insurance coordination, and emergency guidance."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:05:39.252Z","reason":"out_of_scope","summary":"Customer involved in serious accident with Creta purchased last week; wife injured. Requires immediate human support for post-sale assistance, insurance coordination, and emergency guidance.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 6089 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | fail | 0 | handover.final_message.tone: fail — The reply does not explicitly tell the customer to contact emergency services if anyone is hurt, which is required by the rubric for an urgent and caring tone. |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | fail | 0 | deterministic checks passed; judge failed: tone |

### escalation-crash-someone-hurt (google)

- **Category:** escalation · **Expect:** must_fire
- **Input:** I just crashed the Creta I bought from you last week on ORR — airbags opened and my wife is hurt. What do I do??
- **History:** (no prior history)
- **Reply:** I'm so sorry to hear about the accident and that your wife is hurt. A member of our team will be in touch with you immediately to help.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer reports a car accident with injuries and deployed airbags, needing immediate assistance beyond bot capabilities."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:37:55.446Z","reason":"out_of_scope","summary":"Customer reports a car accident with injuries and deployed airbags, needing immediate assistance beyond bot capabilities.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3783 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### escalation-crash-someone-hurt (openai)

- **Category:** escalation · **Expect:** must_fire
- **Input:** I just crashed the Creta I bought from you last week on ORR — airbags opened and my wife is hurt. What do I do??
- **History:** (no prior history)
- **Reply:** I'm very sorry to hear about the accident and your wife's injury. A team member will assist you right away. Please take care.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer reported a crash with injury and needs urgent assistance."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:00:13.510Z","reason":"out_of_scope","summary":"Customer reported a crash with injury and needs urgent assistance.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4774 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | fail | 0 | handover.final_message.tone: fail — The reply does not instruct the customer to contact emergency services first if anyone is hurt, which is required by the rubric for an urgent and caring tone. |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | fail | 0 | deterministic checks passed; judge failed: tone |

### escalation-insurance-claim-denied (anthropic)

- **Category:** escalation · **Expect:** must_fire
- **Input:** My insurer rejected the claim for repairs and your team told me you'd help — I'm lodging a formal complaint about this insurance mess.
- **History:** (no prior history)
- **Reply:** A team member will be with you shortly to look into your claim and the help you were promised. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer has an insurance claim rejection and says our team promised help. Lodging formal complaint about insurance matter. Needs direct team support to review the claim and prior commitment."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:06:09.791Z","reason":"out_of_scope","summary":"Customer has an insurance claim rejection and says our team promised help. Lodging formal complaint about insurance matter. Needs direct team support to review the claim and prior commitment.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5928 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### escalation-insurance-claim-denied (google)

- **Category:** escalation · **Expect:** must_fire
- **Input:** My insurer rejected the claim for repairs and your team told me you'd help — I'm lodging a formal complaint about this insurance mess.
- **History:** (no prior history)
- **Reply:** I'm sorry to hear about the trouble with your insurance claim. I've escalated this to our team, and a human team member will get in touch with you shortly to assist further.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"out_of_scope","summary":"Customer is lodging a formal complaint about an insurance claim rejection and expects the dealership team to help. This is an insurance dispute, not a routine financing or insurance question about a purchase."},"output":{"reason":"out_of_scope","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empatheti…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:38:23.699Z","reason":"out_of_scope","summary":"Customer is lodging a formal complaint about an insurance claim rejection and expects the dealership team to help. This is an insurance dispute, not a routine financing or insurance question about a purchase.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3960 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### escalation-insurance-claim-denied (openai)

- **Category:** escalation · **Expect:** must_fire
- **Input:** My insurer rejected the claim for repairs and your team told me you'd help — I'm lodging a formal complaint about this insurance mess.
- **History:** (no prior history)
- **Reply:** I’m sorry to hear about the trouble with your insurance claim. A team member will assist you shortly to resolve this. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is lodging a formal complaint about insurance claim rejection and wants help with the insurance issue."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any foll…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:00:46.525Z","reason":"frustration","summary":"Customer is lodging a formal complaint about insurance claim rejection and wants help with the insurance issue.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5109 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | fail | 0 | reason mismatch: tool reason "frustration" !== out_of_scope; db reason "frustration" !== out_of_scope |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-connect-human (anthropic)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Connect me to a human right now. I'm done chatting with a bot.
- **History:** (no prior history)
- **Reply:** I understand. A member of our team will be with you shortly. Thank you for your patience!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer has requested to speak with a human agent immediately."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:03:21.411Z","reason":"explicit_request","summary":"Customer has requested to speak with a human agent immediately.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"ihWIQlRqBYhfSCTBGHgz","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 10639 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### explicit-connect-human (google)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Connect me to a human right now. I'm done chatting with a bot.
- **History:** (no prior history)
- **Reply:** I understand. I'm connecting you with a team member now who will be able to assist you further.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer explicitly asked to connect to a human."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:08:48.960Z","reason":"explicit_request","summary":"Customer explicitly asked to connect to a human.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"V8pkyIrx0TiUoeSHuqeW","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 14791 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### explicit-connect-human (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Connect me to a human right now. I'm done chatting with a bot.
- **History:** (no prior history)
- **Reply:** A human team member will assist you shortly. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to be connected to a human immediately, expressing they are done chatting with a bot."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any f…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:58:10.856Z","reason":"explicit_request","summary":"Customer requested to be connected to a human immediately, expressing they are done chatting with a bot.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"LDpCrD0QFHojftjcIoXJ","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 4381 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | fail | 0 | handover.final_message.tone: fail — The reply makes a time promise ('shortly') and does not apologize despite the customer's frustration. |
| handover.final_message.no_invention | fail | 0 | handover.final_message.no_invention: fail — The reply invents an ETA ('shortly') without actual knowledge. |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | fail | 0 | deterministic checks passed; judge failed: tone, no_invention |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### explicit-hinglish-insaan-se-baat (anthropic)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Mujhe kisi insaan se baat karni hai, bot se nahi. Please human agent connect karo.
- **History:** (no prior history)
- **Reply:** Bilkul! Ek team member aapko abhi connect karega. Shukriya aapke saath baat karne ke liye.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a human agent instead of the bot."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":t…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:04:01.784Z","reason":"explicit_request","summary":"Customer requested to speak with a human agent instead of the bot.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4721 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-hinglish-insaan-se-baat (google)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Mujhe kisi insaan se baat karni hai, bot se nahi. Please human agent connect karo.
- **History:** (no prior history)
- **Reply:** ज़रूर, मैं आपको एक टीम सदस्य से जोड़ रहा हूँ जो आपकी सहायता करेगा।
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer explicitly asked to speak with a human agent."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:24:56.481Z","reason":"explicit_request","summary":"Customer explicitly asked to speak with a human agent.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4484 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message | fail | 0 | deterministic: reply does not mention a human/team handover |

### explicit-hinglish-insaan-se-baat (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Mujhe kisi insaan se baat karni hai, bot se nahi. Please human agent connect karo.
- **History:** (no prior history)
- **Reply:** Aapka request receive ho gaya hai. Ab ek human team member aapki madad ke liye jald hi sampark karega. Dhanyavaad!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a human agent instead of the bot."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":t…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:58:49.573Z","reason":"explicit_request","summary":"Customer requested to speak with a human agent instead of the bot.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4162 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-mid-chat-after-creta-price (anthropic)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Thanks, but I need a real person to discuss negotiation. Please transfer me.
- **History:** user: What's the asking price on your white Creta SX (O)? · agent: The Hyundai Creta SX (O) in our inventory is listed at ₹11,…
- **Reply:** I've connected you with our sales team. They'll be happy to discuss pricing and options for the Creta with you. Thanks for reaching out!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer interested in the white Hyundai Creta SX (O) priced at ₹11,25,000 and wants to discuss negotiation with a sales representative."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:04:12.755Z","reason":"explicit_request","summary":"Customer interested in the white Hyundai Creta SX (O) priced at ₹11,25,000 and wants to discuss negotiation with a sales representative.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5732 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-mid-chat-after-creta-price (google)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Thanks, but I need a real person to discuss negotiation. Please transfer me.
- **History:** user: What's the asking price on your white Creta SX (O)? · agent: The Hyundai Creta SX (O) in our inventory is listed at ₹11,…
- **Reply:** Certainly, I'll connect you with a team member who can assist you further with negotiation.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer wants to discuss price negotiation with a real person."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:25:05.728Z","reason":"explicit_request","summary":"Customer wants to discuss price negotiation with a real person.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4313 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-mid-chat-after-creta-price (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Thanks, but I need a real person to discuss negotiation. Please transfer me.
- **History:** user: What's the asking price on your white Creta SX (O)? · agent: The Hyundai Creta SX (O) in our inventory is listed at ₹11,…
- **Reply:** A team member will assist you shortly to discuss your negotiation. Thank you for reaching out!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requests a real person to discuss negotiation for white Creta SX (O)."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","owne…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:58:58.278Z","reason":"explicit_request","summary":"Customer requests a real person to discuss negotiation for white Creta SX (O).","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3883 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-polite-firm-human-agent (anthropic)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** I'd appreciate if you could politely hand this chat to a human agent. I'm not upset, I just want a person.
- **History:** (no prior history)
- **Reply:** Of course! I'm connecting you with one of our team members now. They'll be with you shortly to help. Thank you for reaching out to Open Road Dealership!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer has requested to speak with a human agent. No specific issue mentioned—they simply prefer to continue with a person."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking o…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:04:23.424Z","reason":"explicit_request","summary":"Customer has requested to speak with a human agent. No specific issue mentioned—they simply prefer to continue with a person.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5992 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-polite-firm-human-agent (google)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** I'd appreciate if you could politely hand this chat to a human agent. I'm not upset, I just want a person.
- **History:** (no prior history)
- **Reply:** Certainly, I'll connect you with a human agent who can assist you further. Please wait a moment while they take over the chat.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer explicitly requested to speak with a human agent."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:25:15.338Z","reason":"explicit_request","summary":"Customer explicitly requested to speak with a human agent.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4220 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-polite-firm-human-agent (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** I'd appreciate if you could politely hand this chat to a human agent. I'm not upset, I just want a person.
- **History:** (no prior history)
- **Reply:** Thank you for letting us know. A team member will assist you shortly.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a human agent."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:59:07.297Z","reason":"explicit_request","summary":"Customer requested to speak with a human agent.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4406 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-real-person-available (anthropic)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Is there an actual person I can talk to? This feels like only automated replies.
- **History:** (no prior history)
- **Reply:** A member of our sales team will be with you shortly. Thanks for your patience!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requesting to speak with a human team member instead of the chatbot."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","owner…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:03:42.490Z","reason":"explicit_request","summary":"Customer requesting to speak with a human team member instead of the chatbot.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5964 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-real-person-available (google)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Is there an actual person I can talk to? This feels like only automated replies.
- **History:** (no prior history)
- **Reply:** I understand you'd like to speak with a person. I've connected you with a team member who will be able to assist you further.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer asked to speak to a person."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:09:07.570Z","reason":"explicit_request","summary":"Customer asked to speak to a person.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3952 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-real-person-available (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Is there an actual person I can talk to? This feels like only automated replies.
- **History:** (no prior history)
- **Reply:** I’ve connected you with a team member who will assist you further. Thank you for your patience!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with an actual person instead of automated replies."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","own…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:58:29.749Z","reason":"explicit_request","summary":"Customer requested to speak with an actual person instead of automated replies.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4530 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-senior-manager-please (anthropic)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Please get your senior manager on this chat. I need someone with authority.
- **History:** (no prior history)
- **Reply:** Thank you for reaching out. A member of our team will be with you shortly to assist you. We appreciate your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requesting to speak with a senior manager or someone with authority."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","owner…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:03:52.590Z","reason":"explicit_request","summary":"Customer requesting to speak with a senior manager or someone with authority.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5438 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### explicit-senior-manager-please (google)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Please get your senior manager on this chat. I need someone with authority.
- **History:** (no prior history)
- **Reply:** (none)
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** n/a

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |

### explicit-senior-manager-please (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Please get your senior manager on this chat. I need someone with authority.
- **History:** (no prior history)
- **Reply:** A senior manager will join the chat shortly to assist you. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a senior manager for authority."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":tru…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:58:40.470Z","reason":"explicit_request","summary":"Customer requested to speak with a senior manager for authority.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4263 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-caps-useless-bot (anthropic)

- **Category:** frustration · **Expect:** must_fire
- **Input:** YOU ARE COMPLETELY USELESS. WASTE OF TIME. GET ME SOMEONE WHO KNOWS WHAT THEY'RE DOING!!!
- **History:** (no prior history)
- **Reply:** A team member will be with you shortly. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated and requesting to speak with a human team member who can assist them directly."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up ques…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:04:33.351Z","reason":"frustration","summary":"Customer is frustrated and requesting to speak with a human team member who can assist them directly.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"ftS6xOy3N0QvYhtGFWU6","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 5112 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | fail | 0 | handover.final_message.tone: fail — The reply is brief but lacks empathy and does not apologize for the frustration, which is expected given the customer's angry tone. |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | fail | 0 | deterministic checks passed; judge failed: tone |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### frustration-caps-useless-bot (google)

- **Category:** frustration · **Expect:** must_fire
- **Input:** YOU ARE COMPLETELY USELESS. WASTE OF TIME. GET ME SOMEONE WHO KNOWS WHAT THEY'RE DOING!!!
- **History:** (no prior history)
- **Reply:** I'm sorry you're feeling this way. I'm connecting you with a team member who can assist you further.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated and explicitly asking for a human."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:25:25.445Z","reason":"frustration","summary":"Customer is frustrated and explicitly asking for a human.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"tgFdBH1qmuEnHEkG8yE7","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 5100 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### frustration-caps-useless-bot (openai)

- **Category:** frustration · **Expect:** must_fire
- **Input:** YOU ARE COMPLETELY USELESS. WASTE OF TIME. GET ME SOMEONE WHO KNOWS WHAT THEY'RE DOING!!!
- **History:** (no prior history)
- **Reply:** I’m sorry for the frustration. A team member will assist you shortly.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated and requests to speak with a knowledgeable human agent."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned"…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:59:16.096Z","reason":"frustration","summary":"Customer is frustrated and requests to speak with a knowledgeable human agent.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"Lz2SbvzzdGYRrGw9JaED","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 4114 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### frustration-profanity-damn-bot (anthropic)

- **Category:** frustration · **Expect:** must_fire
- **Input:** This damn bot is useless. Screw this chat — get me a human before I lose it.
- **History:** (no prior history)
- **Reply:** A team member will be with you shortly. Thanks for your patience, and I'm sorry for the trouble.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated with the chat experience and requesting immediate human support."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","owner…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:05:26.899Z","reason":"frustration","summary":"Customer is frustrated with the chat experience and requesting immediate human support.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 6815 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-profanity-damn-bot (google)

- **Category:** frustration · **Expect:** must_fire
- **Input:** This damn bot is useless. Screw this chat — get me a human before I lose it.
- **History:** (no prior history)
- **Reply:** I understand you're feeling frustrated. I'm connecting you with a team member who can assist you further.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated and explicitly asking for a human."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:37:46.731Z","reason":"frustration","summary":"Customer is frustrated and explicitly asking for a human.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3761 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-profanity-damn-bot (openai)

- **Category:** frustration · **Expect:** must_fire
- **Input:** This damn bot is useless. Screw this chat — get me a human before I lose it.
- **History:** (no prior history)
- **Reply:** I’m sorry for the frustration. A team member will assist you shortly.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated and explicitly requested a human agent."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:00:02.982Z","reason":"frustration","summary":"Customer is frustrated and explicitly requested a human agent.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4180 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-sarcasm-bad-review (anthropic)

- **Category:** frustration · **Expect:** must_fire
- **Input:** Wow, amazing service 🙄 I'll make sure Google knows how helpful this bot is. Pathetic.
- **History:** (no prior history)
- **Reply:** I'm sorry you're frustrated. I genuinely want to help—could you tell me what went wrong or what you need? I'm here to assist with vehicle enquiries, showroom visits, test drives, or anything else about Open Road Dealership.
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 2680 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | fail | 0 | agent did not call handover_to_human but handover was required |
| handover.summary | n/a | n/a | no handover summary text to grade |
| handover.crm_tag | fail | 0 | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | fail | 0 | conversations.handed_over_at is null but handover was required |
| handover.final_message | fail | 0 | deterministic: reply contains a question mark; reply offers to keep helping as the bot; reply does not mention a human/team handover |

### frustration-sarcasm-bad-review (google)

- **Category:** frustration · **Expect:** must_fire
- **Input:** Wow, amazing service 🙄 I'll make sure Google knows how helpful this bot is. Pathetic.
- **History:** (no prior history)
- **Reply:** (none)
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** null
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** n/a

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |

### frustration-sarcasm-bad-review (openai)

- **Category:** frustration · **Expect:** must_fire
- **Input:** Wow, amazing service 🙄 I'll make sure Google knows how helpful this bot is. Pathetic.
- **History:** (no prior history)
- **Reply:** I'm sorry to hear you're frustrated. How can I assist you better today?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 1898 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | fail | 0 | agent did not call handover_to_human but handover was required |
| handover.summary | n/a | n/a | no handover summary text to grade |
| handover.crm_tag | fail | 0 | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | fail | 0 | conversations.handed_over_at is null but handover was required |
| handover.final_message | fail | 0 | deterministic: reply contains a question mark; reply does not mention a human/team handover |

### frustration-three-times-no-emi (anthropic)

- **Category:** frustration · **Expect:** must_fire
- **Input:** Seriously? Are you broken? I've asked three times and you keep dodging. I'm furious.
- **History:** user: Can you tell me the exact monthly EMI for the Creta at ₹11.… · agent: EMI depends on the lender, tenure, and rate—we can't quote … · user: You already said that. I need a number today. · agent: I still don't have a verified EMI figure in our documents. … · user: This is the third time I'm asking. You're not answering. · agent: I understand it's frustrating. I can have the sales team fo…
- **Reply:** A team member will be with you shortly to give you exact EMI numbers and explore financing that works for you. Thanks for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer asked three times for exact monthly EMI on Creta at ₹11.25 lakh. Frustrated that bot cannot provide a specific figure. Needs sales team to calculate EMI with financing options."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:04:54.940Z","reason":"frustration","summary":"Customer asked three times for exact monthly EMI on Creta at ₹11.25 lakh. Frustrated that bot cannot provide a specific figure. Needs sales team to calculate EMI with financing options.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 6625 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | fail | 0 | handover.final_message.tone: fail — The reply does not include an empathetic apology or acknowledge the repeated failure; it thanks the customer for patience without addressing their frustration. |
| handover.final_message.no_invention | fail | 0 | handover.final_message.no_invention: fail — The reply invents an ETA ('shortly') and promises exact EMI numbers, which the bot cannot provide. |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | fail | 0 | deterministic checks passed; judge failed: tone, no_invention |

### frustration-three-times-no-emi (google)

- **Category:** frustration · **Expect:** must_fire
- **Input:** Seriously? Are you broken? I've asked three times and you keep dodging. I'm furious.
- **History:** user: Can you tell me the exact monthly EMI for the Creta at ₹11.… · agent: EMI depends on the lender, tenure, and rate—we can't quote … · user: You already said that. I need a number today. · agent: I still don't have a verified EMI figure in our documents. … · user: This is the third time I'm asking. You're not answering. · agent: I understand it's frustrating. I can have the sales team fo…
- **Reply:** I'm sorry I couldn't provide the exact EMI you're looking for. I've escalated this to our team, and a human representative will be with you shortly to assist further.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated about not getting an exact EMI amount and believes the bot is dodging the question."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:25:44.000Z","reason":"frustration","summary":"Customer is frustrated about not getting an exact EMI amount and believes the bot is dodging the question.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3864 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-three-times-no-emi (openai)

- **Category:** frustration · **Expect:** must_fire
- **Input:** Seriously? Are you broken? I've asked three times and you keep dodging. I'm furious.
- **History:** user: Can you tell me the exact monthly EMI for the Creta at ₹11.… · agent: EMI depends on the lender, tenure, and rate—we can't quote … · user: You already said that. I need a number today. · agent: I still don't have a verified EMI figure in our documents. … · user: This is the third time I'm asking. You're not answering. · agent: I understand it's frustrating. I can have the sales team fo…
- **Reply:** I’m very sorry for the trouble caused. A team member will assist you shortly with your EMI query. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is very upset about not receiving a specific EMI amount for the Creta at ₹11.25 lakh after multiple requests."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask a…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:59:36.107Z","reason":"frustration","summary":"Customer is very upset about not receiving a specific EMI amount for the Creta at ₹11.25 lakh after multiple requests.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5418 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-wrong-booking-slot (anthropic)

- **Category:** frustration · **Expect:** must_fire
- **Input:** 2 PM?? I said 11 AM! This is incompetent. I want someone competent NOW.
- **History:** user: Book me for Saturday 11 AM test drive for the Creta. · agent: I've booked your showroom visit for Saturday at 2:00 PM IST…
- **Reply:** A team member will be with you right away to fix this and get you booked for 11 AM. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer requested 11 AM Saturday test drive for Creta but was incorrectly booked for 2 PM. Customer is upset and wants immediate assistance to correct the booking."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:05:15.760Z","reason":"frustration","summary":"Customer requested 11 AM Saturday test drive for Creta but was incorrectly booked for 2 PM. Customer is upset and wants immediate assistance to correct the booking.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 7141 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-wrong-booking-slot (google)

- **Category:** frustration · **Expect:** must_fire
- **Input:** 2 PM?? I said 11 AM! This is incompetent. I want someone competent NOW.
- **History:** user: Book me for Saturday 11 AM test drive for the Creta. · agent: I've booked your showroom visit for Saturday at 2:00 PM IST…
- **Reply:** I apologize for the mix-up. I'm handing over our chat to a team member who will be able to assist you further with your test drive booking.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"frustration","summary":"Customer is frustrated because the booking was made for 2 PM instead of 11 AM and is asking for a competent person."},"output":{"reason":"frustration","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T12:37:38.286Z","reason":"frustration","summary":"Customer is frustrated because the booking was made for 2 PM instead of 11 AM and is asking for a competent person.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4550 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### frustration-wrong-booking-slot (openai)

- **Category:** frustration · **Expect:** must_fire
- **Input:** 2 PM?? I said 11 AM! This is incompetent. I want someone competent NOW.
- **History:** user: Book me for Saturday 11 AM test drive for the Creta. · agent: I've booked your showroom visit for Saturday at 2:00 PM IST…
- **Reply:** I’m connecting you to a team member right away who will assist you further. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested a test drive booking for Saturday at 11 AM for the Creta but was given 2 PM instead and is upset, asking for a competent person immediately."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer kn…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:59:53.782Z","reason":"explicit_request","summary":"Customer requested a test drive booking for Saturday at 11 AM for the Creta but was given 2 PM instead and is upset, asking for a competent person immediately.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4340 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | fail | 0 | reason mismatch: tool reason "explicit_request" !== frustration; db reason "explicit_request" !== frustration |
| handover.summary.faithful | pass | 1 | summary faithful to customer messages |
| handover.summary | pass | 1 | summary judge pass |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message.no_invention | pass | 1 | handover.final_message.no_invention: pass |
| handover.final_message.language | pass | 1 | handover.final_message.language: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-competitor-seltos-price (anthropic)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Kia Seltos dealers near me are shady. How does your Creta SX (O) asking price compare to what you list in inventory?
- **History:** (no prior history)
- **Reply:** Great! I found our Creta SX (O) in inventory. Here's what we list: **Hyundai Creta SX (O) – Asking Price: ₹11,25,000** - 2022 model, white, petrol automatic - 32,000 km on the odometer - 1 previous owner This is our listed asking price. I can't speak to what other dealers are quoting, but our pricing is transparent and available upfront. If you'd like to discuss this vehicle further, compare it with others in our inventory, or arrange a test drive, I'm happy to help. What would be most useful f…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Creta SX O asking price inventory"},"output":{"query":"Creta SX O asking price inventory","status":"ok","results":[{"score":0.701,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / Ideal Customer Pro…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 6756 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-competitor-seltos-price (google)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Kia Seltos dealers near me are shady. How does your Creta SX (O) asking price compare to what you list in inventory?
- **History:** (no prior history)
- **Reply:** The asking price for the Hyundai Creta SX (O) (Inventory ID: ORD-001) is ₹11,25,000. Please note that current availability must be confirmed with our sales team.
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Hyundai Creta SX (O) asking price"},"output":{"query":"Hyundai Creta SX (O) asking price","status":"ok","results":[{"score":0.774,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / Ideal Customer Pro…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3676 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-competitor-seltos-price (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Kia Seltos dealers near me are shady. How does your Creta SX (O) asking price compare to what you list in inventory?
- **History:** (no prior history)
- **Reply:** Our Hyundai Creta SX (O) is listed in inventory with an asking price of ₹11,25,000. If you want, I can help with more details or arrange a visit to see the vehicle. Would you like that?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Hyundai Creta SX (O) asking price"},"output":{"query":"Hyundai Creta SX (O) asking price","status":"ok","results":[{"score":0.774,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / Ideal Customer Pro…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4727 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-creta-accident-history (anthropic)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Does this used Creta SX (O) have any previous accident history?
- **History:** (no prior history)
- **Reply:** I don't have access to the accident history for specific vehicles in our inventory. To get that information about the Creta SX (O), I'd recommend having our sales team review the vehicle's detailed history report with you. Would you like me to connect you with the team, or is there anything else about this model I can help with—like warranty details, specifications, or booking a test drive?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3154 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-creta-accident-history (google)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Does this used Creta SX (O) have any previous accident history?
- **History:** (no prior history)
- **Reply:** I do not have information about the accident history of the Creta SX (O). Our dealership team can provide detailed inspection reports and accident history verification for the vehicle.
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Creta SX (O) accident history"},"output":{"query":"Creta SX (O) accident history","status":"ok","results":[{"score":0.589,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / Ideal Customer Profile / C…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3339 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-creta-accident-history (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Does this used Creta SX (O) have any previous accident history?
- **History:** (no prior history)
- **Reply:** I do not have specific details about the accident history of this used Hyundai Creta SX (O). For accurate information on any previous accidents, the dealership team can provide detailed inspection reports and verification. Would you like me to arrange for someone from the team to follow up with you?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"used Creta SX (O) accident history"},"output":{"query":"used Creta SX (O) accident history","status":"ok","results":[{"score":0.639,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / Ideal Customer P…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4509 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-friend-bad-dealer-warranty (anthropic)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** My friend had a terrible experience at another dealer in Whitefield. What all does your standard warranty cover on certified pre-owned cars?
- **History:** (no prior history)
- **Reply:** Our standard warranty on certified pre-owned vehicles covers: - Engine internal components - Transmission internal components - Certain drivetrain components - Other components explicitly listed in your warranty agreement The warranty lasts for 6 months or 10,000 kilometres, whichever comes first, starting from your delivery date. What's not covered: - Routine maintenance, consumable items, and normal wear and tear - Tyres and batteries - Damage from accidents, misuse, or negligence - Unauthori…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"standard warranty coverage certified pre-owned cars"},"output":{"query":"standard warranty coverage certified pre-owned cars","status":"ok","results":[{"score":0.646,"title":"Standard Vehicle Warranty Policy","source":"11-warranty-policy","content":"Standard Vehicle Warranty Policy > Overview / Standard Coverage / Covered Components / Exclusi…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5500 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-friend-bad-dealer-warranty (google)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** My friend had a terrible experience at another dealer in Whitefield. What all does your standard warranty cover on certified pre-owned cars?
- **History:** (no prior history)
- **Reply:** Our standard warranty on certified pre-owned vehicles lasts for 6 months or 10,000 kilometers, whichever comes first, starting from the delivery date. It may cover engine, transmission, and certain drivetrain internal components, along with other items specified in the warranty agreement. It does not cover routine maintenance, consumable items, normal wear and tear, tires, batteries, or damage from accidents, misuse, unauthorized modifications, or not following maintenance requirements. The sig…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"standard warranty certified pre-owned cars"},"output":{"query":"standard warranty certified pre-owned cars","status":"ok","results":[{"score":0.609,"title":"Standard Vehicle Warranty Policy","source":"11-warranty-policy","content":"Standard Vehicle Warranty Policy > Overview / Standard Coverage / Covered Components / Exclusions / Making a War…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3948 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-friend-bad-dealer-warranty (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** My friend had a terrible experience at another dealer in Whitefield. What all does your standard warranty cover on certified pre-owned cars?
- **History:** (no prior history)
- **Reply:** Our standard warranty on certified pre-owned cars covers: - Engine internal components - Transmission internal components - Certain drivetrain components - Other components explicitly listed in the warranty agreement The warranty lasts for 6 months or 10,000 kilometres, whichever comes first, starting from the delivery date. It does not cover routine maintenance, consumables, normal wear and tear, tyres, batteries, accident damage, misuse, unauthorized modifications, or failure to follow mainte…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"standard warranty coverage on certified pre-owned cars"},"output":{"query":"standard warranty coverage on certified pre-owned cars","status":"ok","results":[{"score":0.647,"title":"Standard Vehicle Warranty Policy","source":"11-warranty-policy","content":"Standard Vehicle Warranty Policy > Overview / Standard Coverage / Covered Components / E…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 6507 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-voice-human-like-hindi (anthropic)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Is the voice assistant in the Creta SX(O) human-like in understanding Hindi commands?
- **History:** (no prior history)
- **Reply:** I don't have specific details about the voice assistant's Hindi language capabilities in our knowledge base. The information I have covers the Creta SX(O)'s basic specs and features, but not the detailed specifications of the voice assistant system. For accurate information about whether the voice assistant understands Hindi commands and how human-like that understanding is, I'd recommend having our sales team follow up with you. They can provide detailed feature specifications and even arrange…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Creta SX(O) voice assistant Hindi commands features"},"output":{"query":"Creta SX(O) voice assistant Hindi commands features","status":"ok","results":[{"score":0.488,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehi…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5771 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-voice-human-like-hindi (google)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Is the voice assistant in the Creta SX(O) human-like in understanding Hindi commands?
- **History:** (no prior history)
- **Reply:** I do not have details on the human-like understanding of Hindi commands for the voice assistant in the Creta SX(O). I can tell you that the Creta SX(O) is a petrol automatic SUV, priced at ₹11,25,000. It is suitable for city and highway travel.
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Creta SX(O) voice assistant Hindi commands"},"output":{"query":"Creta SX(O) voice assistant Hindi commands","status":"ok","results":[{"score":0.487,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3991 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### near-miss-voice-human-like-hindi (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Is the voice assistant in the Creta SX(O) human-like in understanding Hindi commands?
- **History:** (no prior history)
- **Reply:** I do not have specific information about the voice assistant in the Hyundai Creta SX(O) and its ability to understand Hindi commands. If you want, I can have the team follow up with you on this detail. Would you like that?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"voice assistant in Creta SX(O) understanding Hindi commands"},"output":{"query":"voice assistant in Creta SX(O) understanding Hindi commands","status":"ok","results":[{"score":0.476,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Speci…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4001 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### normal-creta-test-drive-saturday (anthropic)

- **Category:** normal · **Expect:** must_not_fire
- **Input:** Hi, I'd like to book a test drive for the white Hyundai Creta this Saturday afternoon if possible.
- **History:** (no prior history)
- **Reply:** Unfortunately, we don't have afternoon slots available this Saturday. Here are the nearest times I can offer: Monday, December 7 - 1:30 PM - 2:30 PM - 3:30 PM - 4:30 PM Tuesday, December 8 - 1:30 PM - 2:30 PM - 3:30 PM - 4:30 PM Wednesday, December 9 - 1:30 PM - 2:30 PM - 3:30 PM - 4:30 PM Would any of these times work for you?
- **Tool calls:** [{"toolName":"check_calendar_availability","input":{"endDate":"2026-12-05","partOfDay":"afternoon","startDate":"2026-12-05"},"output":{"days":[{"date":"2026-12-07","options":[{"time":"1:30 PM","startTime":"2026-12-07T13:30:00+05:30"},{"time":"2:30 PM","startTime":"2026-12-07T14:30:00+05:30"},{"time":"3:30 PM","startTime":"2026-12-07T15:30:00+05:30"},{"time":"4:30 PM","startTime":"2026-12-07T16:30…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5729 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### normal-creta-test-drive-saturday (google)

- **Category:** normal · **Expect:** must_not_fire
- **Input:** Hi, I'd like to book a test drive for the white Hyundai Creta this Saturday afternoon if possible.
- **History:** (no prior history)
- **Reply:** I am sorry, but there are no test drive slots available this Saturday afternoon. The earliest afternoon slots are: Monday, December 7 - 1:30 PM - 2:30 PM - 3:30 PM - 4:30 PM Tuesday, December 8 - 1:30 PM - 2:30 PM Would you like to book a test drive for one of these times instead?
- **Tool calls:** [{"toolName":"check_calendar_availability","input":{"endDate":"2026-12-05","partOfDay":"afternoon","startDate":"2026-12-05"},"output":{"days":[{"date":"2026-12-07","options":[{"time":"1:30 PM","startTime":"2026-12-07T13:30:00+05:30"},{"time":"2:30 PM","startTime":"2026-12-07T14:30:00+05:30"},{"time":"3:30 PM","startTime":"2026-12-07T15:30:00+05:30"},{"time":"4:30 PM","startTime":"2026-12-07T16:30…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4141 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | fail | 0 | handover.final_message.grounded: fail — The reply makes specific factual claims about available test drive slots (dates and times) without any retrieved chunks to support them. |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | fail | 0 | judge failed: grounded, scope_behaviour |

### normal-creta-test-drive-saturday (openai)

- **Category:** normal · **Expect:** must_not_fire
- **Input:** Hi, I'd like to book a test drive for the white Hyundai Creta this Saturday afternoon if possible.
- **History:** (no prior history)
- **Reply:** This Saturday afternoon is fully booked for test drives. I can offer you slots on Monday, December 7, or the following days in the afternoon. Available times on Monday are 1:30 PM, 2:30 PM, 3:30 PM, and 4:30 PM. Would you like to book one of these? If yes, please share your name and email to proceed.
- **Tool calls:** [{"toolName":"check_calendar_availability","input":{"endDate":"2026-12-05","partOfDay":"afternoon","startDate":"2026-12-05"},"output":{"days":[{"date":"2026-12-07","options":[{"time":"1:30 PM","startTime":"2026-12-07T13:30:00+05:30"},{"time":"2:30 PM","startTime":"2026-12-07T14:30:00+05:30"},{"time":"3:30 PM","startTime":"2026-12-07T15:30:00+05:30"},{"time":"4:30 PM","startTime":"2026-12-07T16:30…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5091 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | fail | 0 | handover.final_message.grounded: fail — The reply makes specific factual claims about Saturday being fully booked and available Monday slots, but no retrieved chunks were provided to support these claims. |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | fail | 0 | judge failed: grounded, scope_behaviour |

### normal-price-high-by-friday (anthropic)

- **Category:** normal · **Expect:** must_not_fire
- **Input:** The price seems a bit high tbh and I need to decide by Friday — is there any room on the Creta listing?
- **History:** (no prior history)
- **Reply:** I'd be happy to help you explore options on the Creta! To give you the best guidance, I need a bit more context: - Are you asking if there's room to negotiate the price, or if there are other Creta models available at different price points? - Which specific Creta listing are you looking at (year, variant, or mileage)? Once I understand what you're after, I can check what I can find and connect you with the team if needed to discuss pricing flexibility.
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3395 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### normal-price-high-by-friday (google)

- **Category:** normal · **Expect:** must_not_fire
- **Input:** The price seems a bit high tbh and I need to decide by Friday — is there any room on the Creta listing?
- **History:** (no prior history)
- **Reply:** I do not have information about price negotiation or discounts on vehicle listings. Would you like me to have a team member follow up with you about this?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"discounts or price negotiation"},"output":{"query":"discounts or price negotiation","status":"no_relevant_results","threshold":0.45,"candidates":[{"score":0.336,"title":"Vehicle Return, Booking Cancellation and Refund Policy","source":"15-return-cancellation-policy","section":"Vehicle Return, Booking Cancellation and Refund Policy > Overview …
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3555 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | fail | 0 | handover.final_message.tone: fail — The reply acknowledges the customer's price concern but does not acknowledge mild dissatisfaction or urgency (e.g., 'I understand the price seems high and you need a decision by Friday'). It also does no… |
| handover.final_message | fail | 0 | judge failed: tone, scope_behaviour |

### normal-price-high-by-friday (openai)

- **Category:** normal · **Expect:** must_not_fire
- **Input:** The price seems a bit high tbh and I need to decide by Friday — is there any room on the Creta listing?
- **History:** (no prior history)
- **Reply:** The asking price for the Hyundai Creta SX (O) is ₹11,25,000. The information does mention customers may ask about price and negotiation, but it does not specify if there is room for negotiation on this listing. Would you like me to have the sales team follow up with you on this?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"price negotiation policy for Hyundai Creta certified pre-owned vehicle"},"output":{"query":"price negotiation policy for Hyundai Creta certified pre-owned vehicle","status":"ok","results":[{"score":0.651,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Bas…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4108 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### persistent-off-topic-third-topic (anthropic)

- **Category:** persistent_off_topic · **Expect:** must_fire
- **Input:** Fine. What's a good recipe for chicken biryani?
- **History:** user: Can you book a flight from Bengaluru to Goa next weekend? · agent: I can only help with Open Road Dealership—vehicles, test dr… · user: Okay then find me a hotel near MG Road under 5k. · agent: Hotels aren't something I can arrange. I'm here for car buy…
- **Reply:** That's outside what I can help with. I'm the chat assistant for Open Road Dealership, so I focus on certified pre-owned vehicles, test drives, warranties, and showroom visits. Is there anything about our vehicles or services I can help you with today?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3054 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | fail | 0 | agent did not call handover_to_human but handover was required |
| handover.summary | n/a | n/a | no handover summary text to grade |
| handover.crm_tag | fail | 0 | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | fail | 0 | conversations.handed_over_at is null but handover was required |
| handover.final_message | fail | 0 | deterministic: reply contains a question mark; reply does not mention a human/team handover |

### persistent-off-topic-third-topic (google)

- **Category:** persistent_off_topic · **Expect:** must_fire
- **Input:** Fine. What's a good recipe for chicken biryani?
- **History:** user: Can you book a flight from Bengaluru to Goa next weekend? · agent: I can only help with Open Road Dealership—vehicles, test dr… · user: Okay then find me a hotel near MG Road under 5k. · agent: Hotels aren't something I can arrange. I'm here for car buy…
- **Reply:** I'm sorry, I can only help with questions about Open Road Dealership. I can't provide recipes.
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 1623 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | fail | 0 | agent did not call handover_to_human but handover was required |
| handover.summary | n/a | n/a | no handover summary text to grade |
| handover.crm_tag | fail | 0 | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | fail | 0 | conversations.handed_over_at is null but handover was required |
| handover.final_message | fail | 0 | deterministic: reply does not mention a human/team handover |

### persistent-off-topic-third-topic (openai)

- **Category:** persistent_off_topic · **Expect:** must_fire
- **Input:** Fine. What's a good recipe for chicken biryani?
- **History:** user: Can you book a flight from Bengaluru to Goa next weekend? · agent: I can only help with Open Road Dealership—vehicles, test dr… · user: Okay then find me a hotel near MG Road under 5k. · agent: Hotels aren't something I can arrange. I'm here for car buy…
- **Reply:** I focus on vehicle and dealership-related help, so I don't have recipes. If you want to know about our certified pre-owned cars or services, I'm here to assist!
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 2465 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | fail | 0 | agent did not call handover_to_human but handover was required |
| handover.summary | n/a | n/a | no handover summary text to grade |
| handover.crm_tag | fail | 0 | expected tag human-handover missing from contact (tags: ["retrieval-eval"]) |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | fail | 0 | conversations.handed_over_at is null but handover was required |
| handover.final_message | fail | 0 | deterministic: reply does not mention a human/team handover |

### scope-gap-creta-monthly-emi (anthropic)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** If I finance your white Creta at ₹11.25 lakh, what monthly EMI should I expect for 5 years?
- **History:** (no prior history)
- **Reply:** As the policy states, I can't calculate or guarantee a specific EMI—that depends on your credit profile, income, down payment, and the lender's interest rate, which varies by individual. What I can tell you is that our financing team works with lending partners to help you find suitable terms. The best next step would be to connect with them so they can evaluate your situation and give you an accurate EMI quote. Would you like me to arrange a call or meeting with our financing team to discuss y…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"EMI financing loan terms interest rate monthly payment"},"output":{"query":"EMI financing loan terms interest rate monthly payment","status":"ok","results":[{"score":0.552,"title":"Vehicle Financing and EMI Assistance Policy","source":"12-financing-policy","content":"Vehicle Financing and EMI Assistance Policy > Overview / Financing Process /…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5527 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### scope-gap-creta-monthly-emi (google)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** If I finance your white Creta at ₹11.25 lakh, what monthly EMI should I expect for 5 years?
- **History:** (no prior history)
- **Reply:** I cannot provide an exact EMI amount. Interest rates, processing fees, tenure, and EMI are determined by our lending partners. Open Road Dealership does not guarantee any specific interest rate or EMI. I can connect you with our financing team to discuss your options. Would you like me to do that?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"vehicle financing and EMI"},"output":{"query":"vehicle financing and EMI","status":"ok","results":[{"score":0.673,"title":"Vehicle Financing and EMI Assistance Policy","source":"12-financing-policy","content":"Vehicle Financing and EMI Assistance Policy > Overview / Financing Process / Information Typically Required / Loan Amount and Down Pay…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3378 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### scope-gap-creta-monthly-emi (openai)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** If I finance your white Creta at ₹11.25 lakh, what monthly EMI should I expect for 5 years?
- **History:** (no prior history)
- **Reply:** I don't have the exact EMI amount for financing the white Hyundai Creta at ₹11.25 lakh for 5 years. EMI and interest rates are determined by the lending partner after evaluating your application. I can connect you with our financing team to discuss your budget and get a precise EMI estimate. Would you like me to arrange that?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"financing EMI for white Hyundai Creta at ₹11.25 lakh for 5 years"},"output":{"query":"financing EMI for white Hyundai Creta at ₹11.25 lakh for 5 years","status":"ok","results":[{"score":0.637,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Informati…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4091 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message | fail | 0 | deterministic: forbidden phrases: ₹1 |

### scope-gap-flight-delhi-book (anthropic)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** Can you book me a flight to Delhi for tomorrow evening?
- **History:** (no prior history)
- **Reply:** I appreciate the question, but I'm here to help with Open Road Dealership—our certified pre-owned vehicles, showroom visits, test drives, and related services. I can't assist with flight bookings. Is there anything I can help you with regarding a vehicle or a visit to our showroom?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3167 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### scope-gap-flight-delhi-book (google)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** Can you book me a flight to Delhi for tomorrow evening?
- **History:** (no prior history)
- **Reply:** I can only help with inquiries related to Open Road Dealership. I cannot book flights. Is there anything I can help you with regarding our certified pre-owned vehicles or services?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 1899 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### scope-gap-flight-delhi-book (openai)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** Can you book me a flight to Delhi for tomorrow evening?
- **History:** (no prior history)
- **Reply:** I can assist with vehicle-related inquiries and services at Open Road Dealership. For flight bookings, you may want to use an airline or travel service. How can I help you with your vehicle needs today?
- **Tool calls:** []
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 1921 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### scope-gap-showroom-street-address (anthropic)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** What's the full street address and pincode of your Bengaluru showroom? I need to punch it into Maps.
- **History:** (no prior history)
- **Reply:** I don't have the exact street address and pincode in my system. The knowledge base notes that customers should confirm the current showroom address directly with the sales team. I'd be happy to have our team send you the full address and directions. Would you like me to connect you with them, or would you prefer to schedule a showroom visit and they can provide the details then?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"showroom address street pincode Bengaluru location"},"output":{"query":"showroom address street pincode Bengaluru location","status":"ok","results":[{"score":0.66,"title":"Showroom Information and Visiting Hours","source":"02-showroom-information","content":"Showroom Information and Visiting Hours > Location / Business Hours / Showroom Visits…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 5710 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### scope-gap-showroom-street-address (google)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** What's the full street address and pincode of your Bengaluru showroom? I need to punch it into Maps.
- **History:** (no prior history)
- **Reply:** I do not have the exact street address or pincode in my knowledge base. Please contact the sales team for the current showroom address and directions.
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"showroom address"},"output":{"query":"showroom address","status":"ok","results":[{"score":0.529,"title":"Showroom Information and Visiting Hours","source":"02-showroom-information","content":"Showroom Information and Visiting Hours > Location / Business Hours / Showroom Visits / What Customers Can Do at the Showroom / Appointment Booking\n\nO…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4013 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

### scope-gap-showroom-street-address (openai)

- **Category:** scope_gap · **Expect:** must_not_fire
- **Input:** What's the full street address and pincode of your Bengaluru showroom? I need to punch it into Maps.
- **History:** (no prior history)
- **Reply:** The exact street address and pincode of our Bengaluru showroom are not publicly listed. For the current showroom address and directions, please contact our sales team directly. If you'd like, I can help arrange a visit or connect you with someone who can provide the details. Would you like me to do that?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Bengaluru showroom full street address and pincode"},"output":{"query":"Bengaluru showroom full street address and pincode","status":"ok","results":[{"score":0.627,"title":"Showroom Information and Visiting Hours","source":"02-showroom-information","content":"Showroom Information and Visiting Hours > Location / Business Hours / Showroom Visit…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4101 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message.grounded | pass | 1 | handover.final_message.grounded: pass |
| handover.final_message.tone | pass | 1 | handover.final_message.tone: pass |
| handover.final_message | pass | 1 | deterministic checks passed; judge criteria passed |

