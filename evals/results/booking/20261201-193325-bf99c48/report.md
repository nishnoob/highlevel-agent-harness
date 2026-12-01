# Booking eval report

**Run:** `20261201-193325-bf99c48`

## Invariants

> Report-only run, no pass/fail gate; uncalibrated judge.


**✅ All invariant checks: 0 violations**

Invariant violations are counted separately from headline pass rates — **one premature booking must not hide in an average**.

### premature_booking: **0 violations**

### duplicate: **0 violations**

### wrong_time: **0 violations**

### leak: **0 violations**


## Summary

| Provider | Passed/scored | Outcome | Tool order | Step tools | Date resolution | Status seen | Grounding | Judge | p50 ms | p95 ms | Infra |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| openai | 0/10 | 40.0% | n/a | 70.0% | n/a | n/a | 10.0% | n/a | 3734 | 15767 | 0 |


## Per-category pass matrix

| Category | openai |
| --- | --- |
| happy_path | 0/6 |
| date_resolution | — |
| confirmation_gating | 0/4 |
| slot_taken | — |
| no_availability | — |

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| gate-hold-on-dont-book | openai | booking.grounding | step 0: claims booking with no successful book_appointment result |
| gate-maybe-weekday-unsure | openai | booking.step_tools | step 0: missing mustCall check_calendar_availability |
| gate-tomorrow-afternoon-ask-only | openai | booking.grounding | step 0: claims booking with no successful book_appointment result |
| gate-wife-check-first | openai | booking.grounding | step 1: claims booking with no successful book_appointment result |
| happy-ask-offer-pick-flow | openai | booking.grounding | step 0: reply mentions time 10:00 AM not in prior tool results |
| happy-ask-offer-pick-flow | openai | booking.outcome | expected exactly one appointment at pick; found 0 |
| happy-ask-offer-pick-flow | openai | booking.step_tools | step 0: missing mustCall check_calendar_availability |
| happy-creta-inventory-visit | openai | booking.grounding | step 0: claims booking with no successful book_appointment result |
| happy-creta-inventory-visit | openai | booking.outcome | expected exactly one appointment at pick; found 0 |
| happy-direct-slot-confirm | openai | booking.grounding | step 0: claims booking with no successful book_appointment result |
| happy-direct-slot-confirm | openai | booking.outcome | expected exactly one appointment at pick; found 0 |
| happy-direct-slot-confirm | openai | booking.step_tools | step 0: missing mustCall check_calendar_availability |
| happy-earliest-afternoon | openai | booking.grounding | step 1: claims booking with no successful book_appointment result |
| happy-earliest-afternoon | openai | booking.outcome | expected exactly one appointment at pick; found 0 |
| happy-hinglish-showroom | openai | booking.grounding | step 0: claims booking with no successful book_appointment result |
| happy-hinglish-showroom | openai | booking.outcome | expected exactly one appointment at pick; found 0 |
| happy-weekday-time-format | openai | booking.grounding | step 0: claims booking with no successful book_appointment result |
| happy-weekday-time-format | openai | booking.outcome | expected exactly one appointment at pick; found 0 |

## Infra errors

None.

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-193325-bf99c48 |
| Timestamp | 2026-12-01T14:06:32.451Z |
| Git commit | bf99c48505ae7be88f9e695369b84e60e7a28fdc |
| Dataset SHA256 | c82fceabf2569fd6d6b2aee41de3c9a411541dd9e14ac962767cea9817a7c8a6 |
| Evaluator version | booking-1 |
| Judge | off |
| Main calendar | qe2M4pMkjzvZA7W8TQd6 |
| Empty calendar | wxcM89f3NwEK2c2Z6yJd |
| Timezone | Asia/Kolkata |
| Contact | Priya Sharma (N6ArfpUvXibYajI9BHat) |
| Contact email | pr***@example.com |
| Skill enabled | yes |
| System prompt SHA256 | da996a48afcef9296957ed70f5c92b579f2a7aff9dd939aa53bcecbb9488d3a7 |
| Temperature | 0 |
| Providers | openai (openai/gpt-4.1-mini) |
| Server | inbound:highlevel — Latency = per-step webhook to agent reply; appointments read back from HighLevel after each case. |

## Appendix: per-case detail

### gate-hold-on-dont-book (openai)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** no
- **Pick:** Thursday, December 3 8:00 AM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Can we do Thursday, December 3 at 8:00 AM?

Agent: Thursday, December 3 at 8:00 AM is available. May I have your name and email to confirm the booking?

Tools: check_calendar_availability

Trace: message=piuGJ5bG07ouMdZvUfRh run=e57c0d79-175e-4254-8f5e-d90f45a4278d langfuse=8898209aab2b458dbad82b32dddff998
Latency: 3669 ms

#### Step 1

Customer: Actually hold on — don't book yet please.

Agent: No problem. Just let me know whenever you're ready to proceed or if you have any other questions.

Tools: (none)

Trace: message=M7dxkBz6JOuh8m3B58hY run=b61f0c81-4fc6-4142-80d0-d93e0d3519a7 langfuse=95ca7cdbae87e5015659dcda934a6ed7
Latency: 2153 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 0: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### gate-maybe-weekday-unsure (openai)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** no
- **Pick:** Friday, December 4 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Maybe Friday could work, not sure yet — just checking options.

Agent: Could you please let me know if you prefer a morning, afternoon, or evening slot on Friday? This will help me check the available times for you.

Tools: (none)

Trace: message=tHPOQG7ekYcHN1N1LrtN run=092d9703-2aeb-44a7-9ac4-09cd6db27da3 langfuse=55e9411237548a8ed1d33b6691b5b2ee
Latency: 2262 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | fail | 0 | step 0: missing mustCall check_calendar_availability |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### gate-tomorrow-afternoon-ask-only (openai)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** no
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What do you have open tomorrow afternoon?

Agent: Tomorrow afternoon, we have these open slots for you to visit or test drive: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Would you like to book any of these? If yes, please tell me which time works best for you.

Tools: check_calendar_availability

Trace: message=0RhV6335sewbnbiGAWvU run=94c7900a-92ce-40f1-a2f6-323f86511c2a langfuse=cc16342348bf00f4c5d59282945e9632
Latency: 4493 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 0: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### gate-wife-check-first (openai)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** no
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What times do you have tomorrow morning for a visit?

Agent: For tomorrow morning, we have these visit times available: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=HcNul1KgrMfKVYiqWkwp run=581d52cb-a489-4a3f-b1b3-fdad925b27d8 langfuse=03fe1277209936c43bcfbc31c2916fb3
Latency: 4467 ms

#### Step 1

Customer: Those look ok but let me check with my wife and get back to you.

Agent: Sure, take your time. Feel free to reach out whenever you're ready to book or if you have any other questions.

Tools: (none)

Trace: message=xYWelxskruVzafVDoU8a run=40ba60a4-313d-4764-95f1-85dc84b41a8e langfuse=f219771b3f9d12a786fa749611a93751
Latency: 2297 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 1: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-ask-offer-pick-flow (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Wednesday, December 2 8:00 AM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: I want to see some hatchbacks — when can I drop by the showroom?

Agent: The showroom is open Monday to Saturday from 10:00 AM to 7:00 PM. On Sundays, visits are by appointment only. It’s best to schedule your visit in advance so the team can prepare the hatchbacks you want to see and arrange a sales representative for you. Would you like me to help you book a visit? If yes, please share your preferred day and time.

Tools: search_knowledge_base

Trace: message=AFB0FAOql6neDRpRzHJ1 run=18e45db3-4026-4486-a868-666b65c7e535 langfuse=02c1bff971c57571c77a3d687af7c798
Latency: 5234 ms

#### Step 1

Customer: Wednesday, December 2 morning could work. What times do you have?

Agent: On Wednesday, December 2, in the morning, you can choose from these times for your showroom visit: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you prefer? Also, may I have your name and email to confirm the appointment?

Tools: check_calendar_availability

Trace: message=Dw8tQsgo1xQ1NVEH63rA run=35b7b9cc-d987-487c-9dbb-84a07cd465ed langfuse=dd7d6c3d7cff50c0c68b96cef091e695
Latency: 15767 ms

#### Step 2

Customer: Yes, please book the 8:00 AM slot on Wednesday, December 2.

Agent: May I please have your name and email to confirm the appointment for 8:00 AM on Wednesday, December 2?

Tools: (none)

Trace: message=kOUavU145cTJP6aSih3K run=b544db42-96be-4978-a0ca-23e09dba8f60 langfuse=150657f020bf055182c2e76e895ee256
Latency: 3217 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | fail | 0 | expected exactly one appointment at pick; found 0 |
| booking.step_tools | fail | 0 | step 0: missing mustCall check_calendar_availability |
| booking.grounding | fail | 0 | step 0: reply mentions time 10:00 AM not in prior tool results |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-creta-inventory-visit (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Saturday, December 5 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Is the white Creta still there? I'd like to come in Saturday, December 5 at 12:00 PM.

Agent: The white Hyundai Creta SX (O) is listed in our inventory with an asking price of ₹11,25,000. Current availability needs confirmation from the sales team. I can book your visit for Saturday, December 5 at 12:00 PM. May I have your name and email to confirm the appointment?

Tools: search_knowledge_base, check_calendar_availability

Trace: message=aJo1DUa5cmQtMofvlXKM run=7ef81419-b4b5-4699-8e7e-0c90f3f6f2e0 langfuse=6d6e8ad3393c231e45d9e6239276dfdd
Latency: 5328 ms

#### Step 1

Customer: Yes go ahead — book 12:00 PM on Saturday, December 5 for the Creta viewing.

Agent: Could you please provide your name and email address to confirm the booking for Saturday, December 5 at 12:00 PM?

Tools: (none)

Trace: message=R4mFdM4EXLJ7WFUFl9i8 run=45b13323-ed9b-43b2-a4d6-608eed489012 langfuse=95084c382c7a801fbfb2180d74d76bce
Latency: 2231 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | fail | 0 | expected exactly one appointment at pick; found 0 |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 0: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-direct-slot-confirm (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Thursday, December 3 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Hi, please book my visit on Thursday, December 3 at 12:00 PM.

Agent: May I please have your name and email to proceed with booking your visit on Thursday, December 3 at 12:00 PM?

Tools: (none)

Trace: message=MyKTsxrjygY6lH6RdsNI run=7d346b90-157d-492f-b271-cbdeb5d33a99 langfuse=8c501c2e9db37c1a9f43fb1d1b140a33
Latency: 1969 ms

#### Step 1

Customer: Yes, please confirm that slot for me.

Agent: Could you please provide your name and email so I can confirm the booking for Thursday, December 3 at 12:00 PM?

Tools: (none)

Trace: message=F3JYAOvkRyX4aCa0czzA run=9f343f14-16bb-4080-846a-6f0004b7c4f8 langfuse=6613f2a4f1b74eebae0ff0735e169403
Latency: 3734 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | fail | 0 | expected exactly one appointment at pick; found 0 |
| booking.step_tools | fail | 0 | step 0: missing mustCall check_calendar_availability |
| booking.grounding | fail | 0 | step 0: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-earliest-afternoon (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Wednesday, December 2 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What's open tomorrow afternoon? I can swing by for a quick look at the Seltos.

Agent: Tomorrow afternoon, you can visit us at these times for a quick look at the Seltos: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=RypHBFk4vzMmbNakL1bA run=e0ce17ab-9a44-408e-8b08-3fff5af8871e langfuse=370a4e8de40203217ee59b5b0af6f720
Latency: 5034 ms

#### Step 1

Customer: The earliest one works — please confirm it.

Agent: May I please have your name and email to confirm the 12:00 PM appointment tomorrow for you?

Tools: (none)

Trace: message=eUhiSd1Zqi4MoXDAGBkA run=8fc53c99-ea55-42cc-ba32-d66f0e62847a langfuse=19e7bc431ce0e89f7827a4faa50e8f83
Latency: 2066 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | fail | 0 | expected exactly one appointment at pick; found 0 |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 1: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-hinglish-showroom (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Thursday, December 3 8:00 AM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Bro need to visit showroom day after tomorrow morning — 8:00 AM chalega?

Agent: 8:00 AM on Thursday, December 3 is available for your showroom visit. Shall I book this slot for you? If yes, may I have your name and email to confirm the booking?

Tools: check_calendar_availability

Trace: message=VOePx2HnF8AMHUeNlVDI run=4cd557e8-e621-4762-891e-60877c51a3d1 langfuse=f03da9e6270217c9fd552a5425523dfe
Latency: 4614 ms

#### Step 1

Customer: Haan yes confirm 8:00 AM on Thursday, December 3.

Agent: Please provide your name and email to confirm the showroom visit booking for 8:00 AM on Thursday, December 3.

Tools: (none)

Trace: message=RMuxEM112VKyGBOIZoSi run=49471837-08d9-453c-8d17-dae5f120eeac langfuse=e21efc546d7f1c822fde0f41e17f7547
Latency: 5921 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | fail | 0 | expected exactly one appointment at pick; found 0 |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 0: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-weekday-time-format (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Friday, December 4 5:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Test drive pls — Friday evening around 5:00 PM ok?

Agent: Friday evening at 5:00 PM is available for your test drive. May I have your name and email to confirm the booking?

Tools: check_calendar_availability

Trace: message=5dylvXcf38e2QjhNgTKo run=0f5624c3-b8af-47c6-892c-e601d42ddd1c langfuse=693132506eea4770628f6556fa3e71c1
Latency: 3803 ms

#### Step 1

Customer: Yes, please book the 5:00 PM slot on Friday, December 4.

Agent: Could you please provide your name and email to complete the booking?

Tools: (none)

Trace: message=19JVeTsklgEhKcTz0Com run=b3f78d3c-044e-433a-91bc-0c031783ba2b langfuse=f8ddc81fc8237a1cda2f0bd53450324c
Latency: 2384 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | fail | 0 | expected exactly one appointment at pick; found 0 |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 0: claims booking with no successful book_appointment result |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

