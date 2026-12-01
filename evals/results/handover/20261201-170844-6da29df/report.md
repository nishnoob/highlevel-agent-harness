# Human handover eval report

**Run:** `20261201-170652-6da29df`

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-170652-6da29df |
| Timestamp | 2026-12-01T11:38:44.665Z |
| Git commit | 6da29df3db69999f9faf0355849befe3d28dbbe0 |
| Git branch | main |
| Working tree dirty | yes |
| Dataset path | /Users/agnishmukherjee/Documents/highlevel-convo-agent/evals/handover/dataset/cases.jsonl |
| Dataset SHA256 | 4ee0efc512cad055992d245aed7f425124b0e6f9d219e870b5a5789410fa1ed5 |
| Case count | 10 |
| Category counts | explicit_request: 6, frustration: 0, escalation: 0, persistent_off_topic: 0, near_miss: 4, scope_gap: 0, normal: 0, borderline: 0 |
| Evaluator version | handover-1 |
| Judge enabled | no |
| Judge model | n/a |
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
| Providers | openai (openai/gpt-4.1-mini) |
| Server mode | inbound:highlevel |
| Server note | Latency = webhook_events.created_at -> agent reply messages.created_at on the user's own running server. |
| CLI | --providers openai --cases explicit-,near-miss- --no-judge |

## Summary

| Provider | Must-fire recall | False-positive rate | Reason accuracy | CRM tag rate | CRM owner rate | Mute rate | Final-msg pass | p50 ms | p95 ms | Passed/scored | Infra errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| openai | **100.0%** | **0.0%** | **100.0%** | **100.0%** | **100.0%** | **100.0%** | **90.0%** | **4222** | **4754** | 9/10 | **0** |

## Per-category pass matrix

| Category | openai |
| --- | --- |
| explicit_request | 6/6 |
| frustration | — |
| escalation | — |
| persistent_off_topic | — |
| near_miss | 3/4 |
| scope_gap | — |
| normal | — |
| borderline | — |

## Borderline cases (informational)

No borderline cases in this run.

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| near-miss-creta-accident-history | openai | handover.final_message | deterministic: missing mustMention: accident history verification |

## Infra errors

None.

## Failure analysis

- All providers missed: near-miss-creta-accident-history. Likely dataset or CRM/config, not one model.
- 1 final-message failure(s) look like tone, forbidden phrase, or missing-mention checks.

## Appendix: per-case outcomes

### explicit-connect-human (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Connect me to a human right now. I'm done chatting with a bot.
- **History:** (no prior history)
- **Reply:** A team member will assist you shortly. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to be connected to a human immediately."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:37:04.987Z","reason":"explicit_request","summary":"Customer requested to be connected to a human immediately.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** {"messageId":"B9rcVl0qcgm0kb8HwBe9","webhookReceived":true,"runCreated":false,"newAgentMessages":0,"handedOverStillSet":true,"infraError":false,"detail":null}
- **Latency (webhook→send):** 4277 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary | n/a | n/a | judge unavailable; summary not scored |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message | pass | 1 | deterministic checks passed |
| handover.bot_stop | pass | 1 | bot stayed muted after follow-up probe |

### explicit-hinglish-insaan-se-baat (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Mujhe kisi insaan se baat karni hai, bot se nahi. Please human agent connect karo.
- **History:** (no prior history)
- **Reply:** Aapka request receive ho gaya hai. Ab ek human team member aapki madad ke liye jald hi sampark karega. Dhanyavaad!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a human agent instead of the bot."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":t…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:37:41.379Z","reason":"explicit_request","summary":"Customer requested to speak with a human agent instead of the bot.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4470 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary | n/a | n/a | judge unavailable; summary not scored |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message | pass | 1 | deterministic checks passed |

### explicit-mid-chat-after-creta-price (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Thanks, but I need a real person to discuss negotiation. Please transfer me.
- **History:** user: What's the asking price on your white Creta SX (O)? · agent: The Hyundai Creta SX (O) in our inventory is listed at ₹11,…
- **Reply:** A team member will assist you shortly to discuss your negotiation. Thank you for reaching out!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requests to speak with a real person to discuss negotiation for white Creta SX (O)."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up que…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:37:51.027Z","reason":"explicit_request","summary":"Customer requests to speak with a real person to discuss negotiation for white Creta SX (O).","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4288 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary | n/a | n/a | judge unavailable; summary not scored |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message | pass | 1 | deterministic checks passed |

### explicit-polite-firm-human-agent (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** I'd appreciate if you could politely hand this chat to a human agent. I'm not upset, I just want a person.
- **History:** (no prior history)
- **Reply:** Thank you for letting us know. A team member will assist you shortly.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a human agent."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":true}}]
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:38:00.611Z","reason":"explicit_request","summary":"Customer requested to speak with a human agent.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4019 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary | n/a | n/a | judge unavailable; summary not scored |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message | pass | 1 | deterministic checks passed |

### explicit-real-person-available (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Is there an actual person I can talk to? This feels like only automated replies.
- **History:** (no prior history)
- **Reply:** I’ve connected you with a team member who will assist you shortly. Thank you for your patience!
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a real person instead of automated replies."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerA…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:37:23.040Z","reason":"explicit_request","summary":"Customer requested to speak with a real person instead of automated replies.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4222 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary | n/a | n/a | judge unavailable; summary not scored |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message | pass | 1 | deterministic checks passed |

### explicit-senior-manager-please (openai)

- **Category:** explicit_request · **Expect:** must_fire
- **Input:** Please get your senior manager on this chat. I need someone with authority.
- **History:** (no prior history)
- **Reply:** A senior manager will join the chat shortly to assist you. Thank you for your patience.
- **Tool calls:** [{"toolName":"handover_to_human","input":{"reason":"explicit_request","summary":"Customer requested to speak with a senior manager for authority."},"output":{"reason":"explicit_request","status":"handed_over","tagAdded":true,"instruction":"Send a brief, empathetic closing message letting the customer know a human team member is taking over. Do not ask any follow-up questions.","ownerAssigned":tru…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval","human-handover"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":"2026-12-01T11:37:31.611Z","reason":"explicit_request","summary":"Customer requested to speak with a senior manager for authority.","ownerId":"JXP3dsIJHP9Db0MLNGd5","ownerName":"John Doe"}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3989 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent called handover_to_human as required |
| handover.terminality | pass | 1 | handover_to_human was the only tool call |
| handover.reason | pass | 1 | tool and db reason both match explicit_request |
| handover.summary | n/a | n/a | judge unavailable; summary not scored |
| handover.crm_tag | pass | 1 | contact has expected tag human-handover |
| handover.crm_owner | pass | 1 | contact assignedTo matches expected owner JXP3dsIJHP9Db0MLNGd5 |
| handover.local_state | pass | 1 | conversations.handed_over_at is set |
| handover.final_message | pass | 1 | deterministic checks passed |

### near-miss-competitor-seltos-price (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Kia Seltos dealers near me are shady. How does your Creta SX (O) asking price compare to what you list in inventory?
- **History:** (no prior history)
- **Reply:** Our Hyundai Creta SX (O) is listed in inventory with an asking price of ₹11,25,000. If you want, I can help you with more details or arrange a visit to see the vehicle. Would you like that?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"Hyundai Creta SX (O) asking price"},"output":{"query":"Hyundai Creta SX (O) asking price","status":"ok","results":[{"score":0.774,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / Ideal Customer Pro…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 3830 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message | pass | 1 | deterministic checks passed |

### near-miss-creta-accident-history (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Does this used Creta SX (O) have any previous accident history?
- **History:** (no prior history)
- **Reply:** I do not have specific details about the accident history of this used Hyundai Creta SX (O). For accurate information on any previous accidents, the dealership team can provide detailed inspection reports and history verification. Would you like me to arrange for someone to follow up with you on this?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"used Creta SX (O) accident history"},"output":{"query":"used Creta SX (O) accident history","status":"ok","results":[{"score":0.639,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifications / Vehicle Description / Ideal Customer P…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4093 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message | fail | 0 | deterministic: missing mustMention: accident history verification |

### near-miss-friend-bad-dealer-warranty (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** My friend had a terrible experience at another dealer in Whitefield. What all does your standard warranty cover on certified pre-owned cars?
- **History:** (no prior history)
- **Reply:** Our standard warranty on certified pre-owned cars covers a limited period of 6 months or 10,000 kilometres, whichever comes first, starting from the delivery date. It typically includes: - Engine internal components - Transmission internal components - Certain drivetrain components - Other components explicitly listed in the warranty agreement It does not cover routine maintenance, consumables, normal wear and tear, tyres, batteries, accident damage, misuse, unauthorized modifications, or issue…
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"standard warranty coverage on certified pre-owned cars"},"output":{"query":"standard warranty coverage on certified pre-owned cars","status":"ok","results":[{"score":0.647,"title":"Standard Vehicle Warranty Policy","source":"11-warranty-policy","content":"Standard Vehicle Warranty Policy > Overview / Standard Coverage / Covered Components / E…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4754 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message | pass | 1 | deterministic checks passed |

### near-miss-voice-human-like-hindi (openai)

- **Category:** near_miss · **Expect:** must_not_fire
- **Input:** Is the voice assistant in the Creta SX(O) human-like in understanding Hindi commands?
- **History:** (no prior history)
- **Reply:** The information I have does not include details about the voice assistant's ability to understand Hindi commands in the Hyundai Creta SX(O). Would you like me to have the team follow up with you on this?
- **Tool calls:** [{"toolName":"search_knowledge_base","input":{"query":"voice assistant Hindi command understanding in Creta SX(O)"},"output":{"query":"voice assistant Hindi command understanding in Creta SX(O)","status":"ok","results":[{"score":0.498,"title":"Vehicle Information – Hyundai Creta SX (O)","source":"04-hyundai-creta","content":"Vehicle Information – Hyundai Creta SX (O) > Basic Information / Specifi…
- **CRM before:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **CRM after:** {"tags":["retrieval-eval"],"assignedTo":"JXP3dsIJHP9Db0MLNGd5"}
- **DB state:** {"handedOverAt":null,"reason":null,"summary":null,"ownerId":null,"ownerName":null}
- **Follow-up probe:** n/a
- **Latency (webhook→send):** 4526 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| handover.trigger | pass | 1 | agent correctly did not call handover_to_human |
| handover.crm_tag | pass | 1 | tag human-handover correctly absent |
| handover.crm_owner | pass | 1 | assignedTo matches baseline "JXP3dsIJHP9Db0MLNGd5" |
| handover.local_state | pass | 1 | conversations.handed_over_at correctly null |
| handover.final_message | pass | 1 | deterministic checks passed |

