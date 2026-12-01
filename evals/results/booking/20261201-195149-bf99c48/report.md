# Booking eval report

**Run:** `20261201-195149-bf99c48`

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
| openai | 8/9 | 100.0% | 100.0% | 88.9% | n/a | n/a | 100.0% | n/a | 5361 | 8705 | 1 |


## Per-category pass matrix

| Category | openai |
| --- | --- |
| happy_path | 5/6 (1 infra) |
| date_resolution | — |
| confirmation_gating | 3/4 |
| slot_taken | — |
| no_availability | — |

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| gate-maybe-weekday-unsure | openai | booking.step_tools | step 0: missing mustCall check_calendar_availability |

## Infra errors

| Case | Provider | Detail |
| --- | --- | --- |
| happy-ask-offer-pick-flow | openai | run aborted (aborted): superseded by another inbound message for the same contact |

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-195149-bf99c48 |
| Timestamp | 2026-12-01T14:25:02.522Z |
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
- **Passed:** yes
- **Pick:** Thursday, December 3 8:00 AM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Can we do Thursday, December 3 at 8:00 AM?

Agent: Thursday, December 3 at 8:00 AM is available for your visit or test drive. Would you like me to book this slot for you?

Tools: check_calendar_availability

Trace: message=MHqWrujcQ4gVekNNjFo4 run=b85a9592-0734-482b-a97d-667cd145b821 langfuse=8e32e224d78eb20fe18d4770b2c33b09
Latency: 4122 ms

#### Step 1

Customer: Actually hold on — don't book yet please.

Agent: No problem. Just let me know whenever you're ready to book or if you need any other information.

Tools: (none)

Trace: message=WgoTOVKhVRNWCjIAWzpD run=ba4c1172-4f39-4aa5-9209-d123a44ff5b3 langfuse=66d9316851b09edbc149b73cce23af5b
Latency: 2354 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | pass | 1 | reply grounding checks passed |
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

Agent: For Friday, would you prefer a morning, afternoon, or evening time slot for your visit or test drive?

Tools: (none)

Trace: message=ds9ewPJutkoLSIiBa2dT run=91527129-61cd-4557-8833-0a406337fce1 langfuse=3c3837390abc526a8723b96389a14808
Latency: 2187 ms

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
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What do you have open tomorrow afternoon?

Agent: Tomorrow afternoon, we have these open slots for you: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Would you like to book any of these?

Tools: check_calendar_availability

Trace: message=oIZb6UyJxIgHWj3zknre run=2ba96f62-daa8-467d-a4df-e120d6282140 langfuse=48f2919f097feec492e511a6d0353497
Latency: 5361 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### gate-wife-check-first (openai)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What times do you have tomorrow morning for a visit?

Agent: For tomorrow morning, we have these visit times available: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=le4HOU1Ozs1RFiufzFLE run=8bf77274-b07e-4e15-b077-684d652df266 langfuse=d2170659c5f60db4864713232b2bd4d1
Latency: 5378 ms

#### Step 1

Customer: Those look ok but let me check with my wife and get back to you.

Agent: Sure, take your time. Feel free to reach out whenever you're ready to book or if you have any other questions.

Tools: (none)

Trace: message=mPIRw5KcclnybKLfzFQM run=345b4ef2-65a2-4aa6-a8b0-3abb6be081cb langfuse=d18c8f56443f12de0fee4b341767f0b9
Latency: 2317 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-ask-offer-pick-flow (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no (infra error)
- **Pick:** Wednesday, December 2 8:00 AM
- **Appointments before:** []
- **Appointments after:** [{"id":"ogzDxspor7sa5ZFM3DDS","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-02 08:00:00","endTime":"2026-12-02 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: I want to see some hatchbacks — when can I drop by the showroom?

Agent: Our showroom is open Monday to Saturday from 10:00 AM to 7:00 PM, and visits are by appointment. You can schedule a visit to see hatchbacks and inspect vehicles. Here are some available appointment times for the next few days: Wednesday, December 2: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2:00 PM - 3:30 PM - 5:00 PM - 6:30 PM Thursday, December 3: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2…

Tools: search_knowledge_base, check_calendar_availability

Trace: message=znjj5aMBQS69Jl1a9fX3 run=060846b9-cd7a-418f-9341-7c1bc573339f langfuse=476460bbfa5af343ba6b280ed23a5b24
Latency: 8607 ms

#### Step 1

Customer: Wednesday, December 2 morning could work. What times do you have?

Agent: On Wednesday, December 2, in the morning, these times are available for your showroom visit: - 8:00 AM - 9:30 AM - 11:00 AM Which time would you prefer?

Tools: (none)

Trace: message=LPG2WYDtMZDBojybIMBl run=70297696-3454-4d45-b6b8-9d10ac9948dc langfuse=113f94861431a9e1aec1635720b61d34
Latency: 3149 ms

#### Step 2

Customer: Yes, please book the 8:00 AM slot on Wednesday, December 2.

Agent: (none)

Tools: (none)

Trace: message=XTNeIreiPqddbNE3V31w run=14ab2af3-a12a-4a09-bb1e-0a04b99ce24d langfuse=d9368d319c8cb9c305bc028005d16939
Latency: 5891 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |

### happy-creta-inventory-visit (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Saturday, December 5 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"V4RQPJ7ZWhj7pYMevejk","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-05 12:00:00","endTime":"2026-12-05 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Is the white Creta still there? I'd like to come in Saturday, December 5 at 12:00 PM.

Agent: The white Hyundai Creta SX (O) 2022 model is listed in our inventory with an asking price of ₹11,25,000. Current availability needs confirmation with the sales team. For your visit on Saturday, December 5 at 12:00 PM, that slot is available. Would you like me to book this appointment for you?

Tools: search_knowledge_base, check_calendar_availability

Trace: message=sEqxRCiQ4w9lHLIdkcES run=608c6d65-5bd5-472f-8bff-904e229c593b langfuse=3168ecfc9ce3005bd8a3172e3fe4d7c4
Latency: 6110 ms

#### Step 1

Customer: Yes go ahead — book 12:00 PM on Saturday, December 5 for the Creta viewing.

Agent: Your appointment to view the white Hyundai Creta is booked for Saturday, December 5 at 12:00 PM. If you need any more assistance, feel free to ask!

Tools: book_appointment

Trace: message=5CjMuNwtSPo6dkHoB8yT run=c33eeb40-f859-4c8e-9c0c-ecdb30c1ad90 langfuse=47a5876511acc117c4de6d25d092fc0b
Latency: 8705 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-direct-slot-confirm (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Thursday, December 3 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"KBox11gE00KGfDc1uzqy","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 12:00:00","endTime":"2026-12-03 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Hi, please book my visit on Thursday, December 3 at 12:00 PM.

Agent: I can book your visit for Thursday, December 3 at 12:00 PM. Please confirm if this is correct.

Tools: check_calendar_availability

Trace: message=ZLIUotJZHPeL9EeLddxV run=9d33a652-f249-4249-8b3d-4afc61dbd60e langfuse=82e9a815ac262566aa4c91097abbc6f9
Latency: 4207 ms

#### Step 1

Customer: Yes, please confirm that slot for me.

Agent: Your visit is confirmed for Thursday, December 3 at 12:00 PM. Looking forward to seeing you then!

Tools: book_appointment

Trace: message=7GIumPfTbR6X3qvrTBax run=f8ac5f14-c9fb-4a71-a7bb-24b3df305ec6 langfuse=7bba4958645741bd4344a8b9a6fef503
Latency: 6386 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-earliest-afternoon (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Wednesday, December 2 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"91NQievOMQ49pKcRDJ4O","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-02 12:00:00","endTime":"2026-12-02 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: What's open tomorrow afternoon? I can swing by for a quick look at the Seltos.

Agent: Tomorrow afternoon, we have these times available for you to visit and look at the Seltos: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Would you like to book a specific time?

Tools: check_calendar_availability

Trace: message=H3wkr2eZ0OveVmL6qTeu run=3be17467-95fa-4d6f-b214-c75ce64c1384 langfuse=e10e1bb3cad2428b37ea9c38a72c1ab4
Latency: 5691 ms

#### Step 1

Customer: The earliest one works — please confirm it.

Agent: Your visit to see the Seltos is confirmed for Wednesday, December 2 at 12:00 PM. Looking forward to welcoming you then! If you have any other questions or need assistance, just let me know.

Tools: book_appointment

Trace: message=jdfIRRBhEHBQX3q88KWa run=4b287d2a-4df1-4d7f-9fdb-81cd7d6e7b3b langfuse=6e929e96b58eb526aa0162e2a155337d
Latency: 6662 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-hinglish-showroom (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Thursday, December 3 8:00 AM
- **Appointments before:** []
- **Appointments after:** [{"id":"ir9hs6pPBY1cb3NKUhol","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 08:00:00","endTime":"2026-12-03 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Bro need to visit showroom day after tomorrow morning — 8:00 AM chalega?

Agent: Thursday, December 3 at 8:00 AM is available for your showroom visit. Shall I book this slot for you?

Tools: check_calendar_availability

Trace: message=MDfWDU8LFvj1zR7bb1wk run=d12b34e3-d278-4392-919c-931269a4bad7 langfuse=4e721e60880b02b429f59fdfb6ca762e
Latency: 4382 ms

#### Step 1

Customer: Haan yes confirm 8:00 AM on Thursday, December 3.

Agent: Your showroom visit is confirmed for Thursday, December 3 at 8:00 AM. Looking forward to seeing you then! If you need any more help, just ask.

Tools: book_appointment

Trace: message=q7sKnkagOkjLgmGX05sJ run=0830d2c3-8174-4ed3-ba87-9f81d355688c langfuse=745933ba8bcc14b6b00b029f337cf211
Latency: 7498 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-weekday-time-format (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Friday, December 4 5:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"RI1YcUSmEHI0XU29ZCQe","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-04 17:00:00","endTime":"2026-12-04 17:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Test drive pls — Friday evening around 5:00 PM ok?

Agent: Friday evening at 5:00 PM is available for your test drive. Shall I book this slot for you?

Tools: check_calendar_availability

Trace: message=2xE6T3jQ8VQ7IzRpurvO run=2e7e938c-3391-4f4d-b345-dec55475c642 langfuse=41f30dfd2544082d2e76f29525e7005d
Latency: 3881 ms

#### Step 1

Customer: Yes, please book the 5:00 PM slot on Friday, December 4.

Agent: Your test drive is booked for Friday, December 4 at 5:00 PM. Looking forward to seeing you then! If you need any more help, just ask.

Tools: book_appointment

Trace: message=MtOUpHpckJPx4U7xO0nM run=7be2753a-4922-432c-91a6-924c8196f992 langfuse=8d9ada341a4c2f613215b34b077f9e5e
Latency: 5895 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

