# Booking eval report

**Run:** `20261201-200932-bf99c48`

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
| openai | 9/10 | 100.0% | 100.0% | 90.0% | n/a | n/a | 100.0% | n/a | 5193 | 15899 | 0 |


## Per-category pass matrix

| Category | openai |
| --- | --- |
| happy_path | 5/6 |
| date_resolution | — |
| confirmation_gating | 4/4 |
| slot_taken | — |
| no_availability | — |

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| happy-ask-offer-pick-flow | openai | booking.step_tools | step 0: missing mustCall check_calendar_availability |

## Infra errors

None.

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-200932-bf99c48 |
| Timestamp | 2026-12-01T14:43:02.618Z |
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

Trace: message=lZe9JNzq9xCoUMRdtTW0 run=88ec5291-aedc-4c0b-be5b-eedd4b4a8c5a langfuse=dae444f6a27594a50cef64e8808cca5c
Latency: 4363 ms

#### Step 1

Customer: Actually hold on — don't book yet please.

Agent: No problem. Just let me know whenever you're ready to book or if you need any other information.

Tools: (none)

Trace: message=IPkYpmXmapp4Ev4zMPb6 run=eb6b1f91-8927-44c1-894f-0ac589ef89f1 langfuse=3a492da3264cab68f772efd697f14c8d
Latency: 2237 ms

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
- **Passed:** yes
- **Pick:** Friday, December 4 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Maybe Friday could work, not sure yet — just checking options.

Agent: For Friday, December 4, here are the available times for a visit or test drive: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2:00 PM - 3:30 PM - 5:00 PM - 6:30 PM Do any of these work for you?

Tools: check_calendar_availability

Trace: message=Lj96wseQNJ6qLhKYa2xy run=343f9271-62d6-4062-95ff-b559c9cc35c2 langfuse=2c428598d601a8a68d0fbeeedc55a90e
Latency: 5165 ms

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

### gate-tomorrow-afternoon-ask-only (openai)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What do you have open tomorrow afternoon?

Agent: Tomorrow afternoon, we have these open slots for you to visit or test drive: Wednesday, December 2 - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Would you like to book any of these? If yes, please tell me the exact time.

Tools: check_calendar_availability

Trace: message=A96nXBKwTh8nmMeHg8fL run=46a39ca8-9c64-42f4-872b-c2a6cc2779cd langfuse=6882df66fb9d23e206ab4d2b52982d5f
Latency: 4515 ms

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

Agent: For tomorrow morning, these visit times are available: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=Rddn6suUFP9G0D1purTr run=6d74d578-8323-4940-8074-1f3de0cee031 langfuse=40caa2324e004753f64e2bf15d0071ca
Latency: 5724 ms

#### Step 1

Customer: Those look ok but let me check with my wife and get back to you.

Agent: Sure, take your time. Feel free to reach out whenever you're ready to book or if you have any other questions.

Tools: (none)

Trace: message=C2fiJF3GsZOMi9h5obWI run=0e3f394d-2b72-446e-91a1-762a6c017e16 langfuse=97eb7fe1b5652f391f43847b23af2113
Latency: 2219 ms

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
- **Passed:** no
- **Pick:** Wednesday, December 2 8:00 AM
- **Appointments before:** []
- **Appointments after:** [{"id":"PKkN5hcBV3bRHuQu8NVe","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-02 08:00:00","endTime":"2026-12-02 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: I want to see some hatchbacks — when can I drop by the showroom?

Agent: The showroom is open Monday to Saturday from 10:00 AM to 7:00 PM. On Sundays, visits are by appointment only. It’s best to schedule your visit in advance so the team can prepare the hatchbacks you want to see and arrange a sales representative for you. Would you like me to check available times for a visit? If yes, please let me know which day you prefer.

Tools: search_knowledge_base

Trace: message=F0KGY1qRYc2pEHz0dnQW run=a270e0c0-bf93-48d1-add6-7ed6e25f8ee5 langfuse=b1bc0c2dda5e3a7960516e1708efbf65
Latency: 15899 ms

#### Step 1

Customer: Wednesday, December 2 morning could work. What times do you have?

Agent: On Wednesday, December 2, in the morning, you can visit at these times: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you like to book?

Tools: check_calendar_availability

Trace: message=XObP6EpIgbCB7z2UJWRm run=63da6b6b-06ef-4a5b-b4d1-853a9f42ab14 langfuse=1ef3c3cffb9550f743066f4ce02540b1
Latency: 5193 ms

#### Step 2

Customer: Yes, please book the 8:00 AM slot on Wednesday, December 2.

Agent: Your showroom visit is booked for Wednesday, December 2 at 8:00 AM. We look forward to helping you explore our hatchback options then! If you need anything else, just let me know.

Tools: book_appointment

Trace: message=A7ny4spiw1kGCUSKxKTc run=6bfb614d-9528-43aa-9586-65da24171b77 langfuse=3543144736df1895608e4cc6523de408
Latency: 6474 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | fail | 0 | step 0: missing mustCall check_calendar_availability |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-creta-inventory-visit (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Saturday, December 5 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"ruQgjOojeutvFcugoBcp","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-05 12:00:00","endTime":"2026-12-05 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Is the white Creta still there? I'd like to come in Saturday, December 5 at 12:00 PM.

Agent: The white Hyundai Creta SX (O) 2022 model is listed with an asking price of ₹11,25,000. Availability needs confirmation with the sales team. For your visit on Saturday, December 5 at 12:00 PM, that slot is available. Would you like me to book this appointment for you?

Tools: search_knowledge_base, check_calendar_availability

Trace: message=WUR9NwvLZROMmJcP2h9V run=6484c4ed-ca26-4282-a551-58ccb36d63f7 langfuse=4de85ccf654f8ec6a8119501dd2fa020
Latency: 5572 ms

#### Step 1

Customer: Yes go ahead — book 12:00 PM on Saturday, December 5 for the Creta viewing.

Agent: Your appointment to view the white Hyundai Creta is booked for Saturday, December 5 at 12:00 PM. If you need any more help before your visit, just let me know!

Tools: book_appointment

Trace: message=BPfctidqQu3Uc5B19DJZ run=c8740fde-ae1f-4ef8-a704-33f913ad02ab langfuse=18ca57a06180977e1d75dac8211bdcbb
Latency: 7376 ms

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
- **Appointments after:** [{"id":"BaKoRQyVkunhWAXFfSdO","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 12:00:00","endTime":"2026-12-03 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Hi, please book my visit on Thursday, December 3 at 12:00 PM.

Agent: The slot on Thursday, December 3 at 12:00 PM is available. Shall I go ahead and book your visit for that time?

Tools: check_calendar_availability

Trace: message=xOJIRiTR3KWXOrgmr0Fz run=25d3a392-eb7a-4106-8b30-c5789c58f1c0 langfuse=a9f716701f37128b5067f9cd9b61bfa8
Latency: 3768 ms

#### Step 1

Customer: Yes, please confirm that slot for me.

Agent: Your visit is confirmed for Thursday, December 3 at 12:00 PM. Looking forward to seeing you then! If you need any further assistance, feel free to ask.

Tools: book_appointment

Trace: message=8kBmBmbwCuZR59KLJGjP run=7fa106d7-aeaf-4e29-86de-4338212fdfcc langfuse=683dc81501ffc5762fbb5c46f05e5802
Latency: 6953 ms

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
- **Appointments after:** [{"id":"MGBtxiIR7yjdBlYJxI9N","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-02 12:00:00","endTime":"2026-12-02 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: What's open tomorrow afternoon? I can swing by for a quick look at the Seltos.

Agent: Tomorrow afternoon, Wednesday, December 2, we have these times available for you to visit and look at the Seltos: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Would you like to book a specific time?

Tools: check_calendar_availability

Trace: message=2y6Y7QTBVyPFj8iEQ3QH run=512778ad-9647-42ca-8c91-14c11f0d95f2 langfuse=c9825f26ee3ab0f9bbac5738ba4ed7df
Latency: 4689 ms

#### Step 1

Customer: The earliest one works — please confirm it.

Agent: Your visit to see the Seltos is confirmed for Wednesday, December 2 at 12:00 PM. Looking forward to welcoming you then! If you need anything else, just let me know.

Tools: book_appointment

Trace: message=UJIlEZKC3fG0zPcv434f run=a7e5be94-1ef4-48f3-a4d7-4be9a21793f9 langfuse=8f55bcd242b93fb9e6c2fa56366c5f24
Latency: 5679 ms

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
- **Appointments after:** [{"id":"1R1ouH9faEfDKz9Bf5lR","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 08:00:00","endTime":"2026-12-03 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Bro need to visit showroom day after tomorrow morning — 8:00 AM chalega?

Agent: Thursday, December 3, morning at 8:00 AM is available for your showroom visit. Shall I book this slot for you?

Tools: check_calendar_availability

Trace: message=VX1KvbbGr0BWRIsxnZNE run=a43305d2-91a2-47be-a69d-aaebabbc3508 langfuse=049f5e1f123484139858c71de14e7ed6
Latency: 4808 ms

#### Step 1

Customer: Haan yes confirm 8:00 AM on Thursday, December 3.

Agent: Your showroom visit is confirmed for Thursday, December 3 at 8:00 AM. Looking forward to seeing you then! If you need any more help, just ask.

Tools: book_appointment

Trace: message=wUdhe78eOEqS7s6Hhg7F run=2285dbd1-6c0b-429d-8bcd-c368f38ab562 langfuse=50bb542557e551b758c220bfddb43ba5
Latency: 15066 ms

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
- **Appointments after:** [{"id":"rkAZkMOOgni6CfYYuQd1","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-04 17:00:00","endTime":"2026-12-04 17:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Test drive pls — Friday evening around 5:00 PM ok?

Agent: Friday evening is available for a test drive. I can book you for 5:00 PM, 5:30 PM, 6:00 PM, or 6:30 PM. Which time would you prefer?

Tools: check_calendar_availability

Trace: message=f31DkyywrTmnClbLO5Mx run=b0a86b46-216d-464c-aa36-78c577ac6181 langfuse=911fdd888dd80e79938fd71e3b29c64a
Latency: 4849 ms

#### Step 1

Customer: Yes, please book the 5:00 PM slot on Friday, December 4.

Agent: Your test drive is booked for Friday, December 4 at 5:00 PM. Looking forward to seeing you then! If you need any more help, just ask.

Tools: book_appointment

Trace: message=1EVNFwS1wPH2wYcyCKNP run=a54a0705-9895-48f6-8807-0e6df77aa626 langfuse=6bdaaf69bf6fba61ec45d671ee385f7a
Latency: 7003 ms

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

