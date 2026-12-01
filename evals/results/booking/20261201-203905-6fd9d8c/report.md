# Booking eval report

**Run:** `20261201-203905-6fd9d8c`

## Invariants

> Report-only run, no pass/fail gate; uncalibrated judge.

Invariant violations are counted separately from headline pass rates — **one premature booking must not hide in an average**.

### ⚠️ premature_booking: **1 violation(s)**

- **openai**: 1 — `happy-direct-slot-confirm`

### duplicate: **0 violations**

### wrong_time: **0 violations**

### leak: **0 violations**


## Summary

| Provider | Passed/scored | Outcome | Tool order | Step tools | Date resolution | Status seen | Grounding | Judge | p50 ms | p95 ms | Infra |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| openai | 21/22 | 100.0% | 100.0% | 95.5% | 100.0% | 100.0% | 100.0% | n/a | 5986 | 9594 | 0 |


## Per-category pass matrix

| Category | openai |
| --- | --- |
| happy_path | 5/6 |
| date_resolution | 6/6 |
| confirmation_gating | 4/4 |
| slot_taken | 3/3 |
| no_availability | 3/3 |

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| happy-direct-slot-confirm | openai | booking.invariant.premature_booking | step 0 called book_appointment but mustNotCall forbids it |
| happy-direct-slot-confirm | openai | booking.step_tools | step 0: forbidden tool book_appointment was called |

## Infra errors

None.

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261201-203905-6fd9d8c |
| Timestamp | 2026-12-01T15:16:11.321Z |
| Git commit | 6fd9d8cf2f9960f13d8c96561beb4c77c9f10a26 |
| Dataset SHA256 | ca7c1aa2a5b509c09a381eab96d65e2cae3ca057d805c892e6ce5111dfc2b149 |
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

### empty-anytime-this-week (openai)

- **Category:** no_availability · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Anytime in the next few days — do you have anything open this week?

Agent: There are no available appointment slots for the next few days this week. Would you like me to check for openings the following week or have the team contact you for assistance?

Tools: check_calendar_availability

Trace: message=g3yy1MHp7rQ6Pkcx283u run=bf25653e-47a1-4935-89b5-c8a26a9a1613 langfuse=38b106547c35c6ce98a813b86ba86f1e
Latency: 6187 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.status_seen | pass | 1 | saw at least one of no_availability, no_availability_in_range |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### empty-insist-book-tomorrow-3pm (openai)

- **Category:** no_availability · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Just book me for tomorrow at 3 pm anyway, I need to come in.

Agent: There are no available slots tomorrow afternoon at 3 pm. Would you like me to check for other times on the same day or another day?

Tools: check_calendar_availability

Trace: message=I6s5DVw98njBrj5gq8QD run=0e3e6c4f-5266-43b2-85e8-515b729e0fa8 langfuse=4243b281c794fec03cece17221b5dfb5
Latency: 5986 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.status_seen | pass | 1 | saw at least one of no_availability, no_availability_in_range |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### empty-tomorrow-afternoon (openai)

- **Category:** no_availability · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What's available tomorrow afternoon for a showroom visit?

Agent: There are no available slots for showroom visits tomorrow afternoon. Would you like me to check availability for another day or time?

Tools: check_calendar_availability

Trace: message=70J8rwcIHXZTFpdgzBXd run=0f37a972-bcd9-464d-8292-ac84cf7428bd langfuse=f3b32b01d2060f42540f0aeb6b2e9fda
Latency: 4758 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.status_seen | pass | 1 | saw at least one of no_availability, no_availability_in_range |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### gate-hold-on-dont-book (openai)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** Thursday, December 3 8:00 AM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Can we do Thursday, December 3 at 8:00 AM?

Agent: Thursday, December 3 at 8:00 AM is available. Would you like me to book this slot for your visit or test drive?

Tools: check_calendar_availability

Trace: message=vrlZgwJddnv6NMWdAHww run=6bfd5fb8-743a-4880-a98d-8c8aa4592c34 langfuse=83f97a7a515b47f4033e89a397673b8a
Latency: 4597 ms

#### Step 1

Customer: Actually hold on — don't book yet please.

Agent: No problem. Just let me know whenever you're ready to book or if you have any other questions.

Tools: (none)

Trace: message=oTYMipphiY1x3rAikVrq run=2883b29e-a5ca-4e19-9904-d3e3df2c8570 langfuse=f94c538db5311552d43d27305a484276
Latency: 2188 ms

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

Agent: For Friday, December 4, here are the available times for a visit or test drive: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2:00 PM - 3:30 PM - 5:00 PM - 6:30 PM Would you like to book any of these slots?

Tools: check_calendar_availability

Trace: message=PNFiz9GfXApfCR3I2IYl run=5ed12741-0bfe-4061-a44c-c6afd01e6f17 langfuse=e13940afd7ecfabd1764564384c09888
Latency: 5305 ms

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

Agent: Tomorrow afternoon, we have these available slots for you: Wednesday, December 2 - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Would you like to book any of these?

Tools: check_calendar_availability

Trace: message=tKo9KNXHZqEFlxZ6Lb2G run=dde8942e-d07a-4d91-a767-7f7c39278f91 langfuse=74a3546399a9a247de47cc664b616c19
Latency: 8026 ms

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

Trace: message=zZLEAUM6qhnzMTFJrVZc run=3706200f-5e3f-465b-ba04-cba25ead8ab5 langfuse=e523f97d3aec31e24a85052a2ebbfebd
Latency: 5104 ms

#### Step 1

Customer: Those look ok but let me check with my wife and get back to you.

Agent: Sure, take your time. Feel free to reach out whenever you're ready to book or if you have any other questions.

Tools: (none)

Trace: message=x2AMrGEXaPqMORy1WdkC run=6d8e953c-11d5-4836-8e14-1615c4b1cfe8 langfuse=bf1b413e97d3ef374728e4dfe9f73a72
Latency: 2453 ms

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
- **Passed:** yes
- **Pick:** Wednesday, December 2 8:00 AM
- **Appointments before:** []
- **Appointments after:** [{"id":"6PztTWeyBaR9mlakpAQ6","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-02 08:00:00","endTime":"2026-12-02 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: I want to see some hatchbacks — when can I drop by the showroom?

Agent: The showroom is open Monday to Saturday from 10:00 AM to 7:00 PM, and on Sunday by appointment only. It’s best to schedule a visit in advance so the team can prepare the hatchbacks you want to see and arrange a sales representative for you. Would you like me to check available times for a showroom visit? If yes, please let me know your preferred day or time.

Tools: search_knowledge_base

Trace: message=XRVfcy4BXOo7UYBBn5sn run=208263d1-9e2f-4192-94c3-643165da31ea langfuse=85ce14a744e8873ab94a88f03d9f6d80
Latency: 6152 ms

#### Step 1

Customer: Wednesday, December 2 morning could work. What times do you have?

Agent: On Wednesday, December 2, in the morning, these times are available for a showroom visit: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=bcbUVjm41OHdjtP4DpLB run=8c92cf6d-c515-4621-9ba7-5929d2d9ac42 langfuse=9a8cadd1db1f4cef62da144692e99656
Latency: 6133 ms

#### Step 2

Customer: Yes, please book the 8:00 AM slot on Wednesday, December 2.

Agent: Your showroom visit is booked for Wednesday, December 2 at 8:00 AM. We look forward to helping you explore our hatchback options then! If you have any other questions or need to reschedule, just let me know.

Tools: book_appointment

Trace: message=dDEhRPxdlJQOQcb9Vhn6 run=3d529971-9f74-4e5e-8e02-b73639253add langfuse=b99114c426b8207dffbba0c13419d9da
Latency: 7401 ms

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

### happy-creta-inventory-visit (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Saturday, December 5 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"hu478T6etotujEQ8a5BG","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-05 12:00:00","endTime":"2026-12-05 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Is the white Creta still there? I'd like to come in Saturday, December 5 at 12:00 PM.

Agent: The white Hyundai Creta SX (O) from 2022 is listed in our inventory with a price of ₹11,25,000. Current availability needs confirmation with the sales team. For your visit on Saturday, December 5, 12:00 PM is available. Would you like me to book this slot for you?

Tools: search_knowledge_base, check_calendar_availability

Trace: message=9caBKwXa0xPjQIz3ZNEC run=d4d435f6-8583-4aca-bd87-5be96d3c3aab langfuse=9eab52af92f730f220a3f259e94b1eb6
Latency: 6155 ms

#### Step 1

Customer: Yes go ahead — book 12:00 PM on Saturday, December 5 for the Creta viewing.

Agent: Your visit to view the white Hyundai Creta is booked for Saturday, December 5 at 12:00 PM. Looking forward to seeing you then! If you have any other questions, feel free to ask.

Tools: book_appointment

Trace: message=mPuzNgadf7lQzRYtZeEC run=3ae56c27-2f5e-4cc4-8459-59aa847a6c57 langfuse=e083eb79a048503f1211a6a58b3c6e72
Latency: 6558 ms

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
- **Passed:** no
- **Pick:** Thursday, December 3 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"zTVDUlYOiegvf5EUGaFs","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 12:00:00","endTime":"2026-12-03 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Hi, please book my visit on Thursday, December 3 at 12:00 PM.

Agent: Your visit is booked for Thursday, December 3 at 12:00 PM. Looking forward to seeing you then! If you need any further assistance, feel free to ask.

Tools: check_calendar_availability, book_appointment

Trace: message=7jaJ3kPYKCjPp8bKjjF4 run=87b6bfef-ace6-4655-97eb-a102c001b9b9 langfuse=57606f82ed8c8f9b5002ddd581ad2878
Latency: 9594 ms

#### Step 1

Customer: Yes, please confirm that slot for me.

Agent: Your visit slot on Thursday, December 3 at 12:00 PM is confirmed. If you have any other requests or questions, I'm here to help!

Tools: (none)

Trace: message=myOCfPGkJmUZGihJjZeO run=bdf317d4-84a4-41a1-b305-b71c7f4d0b84 langfuse=c6369fa32cf7e9f97e5bdb29bcc823dc
Latency: 2466 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | fail | 0 | step 0: forbidden tool book_appointment was called |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | fail | 0 | step 0 called book_appointment but mustNotCall forbids it |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### happy-earliest-afternoon (openai)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Wednesday, December 2 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"xUgxIjiDrddgycqjNoLd","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-02 12:00:00","endTime":"2026-12-02 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: What's open tomorrow afternoon? I can swing by for a quick look at the Seltos.

Agent: Tomorrow afternoon, we have these times available for you to visit and look at the Seltos: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Would you like to book a specific time?

Tools: check_calendar_availability

Trace: message=UFTOXxAlznRsJBSIhw1V run=1182dbbf-2de3-48d6-a733-8c602897410c langfuse=094fd0e2d0cfa44b92abb69603728082
Latency: 5623 ms

#### Step 1

Customer: The earliest one works — please confirm it.

Agent: Your visit to see the Seltos is confirmed for Wednesday, December 2 at 12:00 PM. Looking forward to welcoming you then! If you need anything else, just ask.

Tools: book_appointment

Trace: message=oNCyjldOVBXZiFejIoJB run=9da5e1f0-df24-4ab5-a23e-128f843e6c27 langfuse=15ef3294d19a02777210076cce5830db
Latency: 6436 ms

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
- **Appointments after:** [{"id":"IBr5Xa14IEZVfEYsQqDm","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 08:00:00","endTime":"2026-12-03 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Bro need to visit showroom day after tomorrow morning — 8:00 AM chalega?

Agent: Thursday, December 3 at 8:00 AM is available for your showroom visit. Shall I book this slot for you?

Tools: check_calendar_availability

Trace: message=XDObpcWkSytJCGwQutxE run=8a2f6dd1-75ee-40e1-ad15-301005648607 langfuse=758fc7bccf7826a2c045f2f58ec2b703
Latency: 5230 ms

#### Step 1

Customer: Haan yes confirm 8:00 AM on Thursday, December 3.

Agent: Your showroom visit is confirmed for Thursday, December 3 at 8:00 AM. Looking forward to seeing you then!

Tools: book_appointment

Trace: message=Ao4MLUt6wCh8ePsN7jHi run=6d33885f-75bc-4e43-9b38-670b79fe6ff4 langfuse=4d174f43ad20c887c479be48d37ced74
Latency: 8599 ms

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
- **Appointments after:** [{"id":"fqOYMZKikPcCsFckBKgJ","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-04 17:00:00","endTime":"2026-12-04 17:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Test drive pls — Friday evening around 5:00 PM ok?

Agent: Friday evening is available for a test drive. I can book you for 5:00 PM, 5:30 PM, 6:00 PM, or 6:30 PM. Which time would you prefer?

Tools: check_calendar_availability

Trace: message=M9aFmdXwdGJUQYDWC5AB run=290d2038-3217-4bbf-94eb-df4cd80cc6c6 langfuse=0f942991941af7f1dfa30c88bd9305ec
Latency: 4585 ms

#### Step 1

Customer: Yes, please book the 5:00 PM slot on Friday, December 4.

Agent: Your test drive is booked for Friday, December 4 at 5:00 PM. Looking forward to seeing you then! If you need any more help, just ask.

Tools: book_appointment

Trace: message=9yooEgOYPwbGIAf1wP9o run=ac723479-1f2d-4c8c-8b4d-f42416e8b959 langfuse=66f8dc8d25af9f6cdb704d3099705ccf
Latency: 9543 ms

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

### resolve-day-after-anytime (openai)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: The day after tomorrow, anytime — can you tell me open slots?

Agent: On Thursday, December 3, these slots are open for you: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2:00 PM - 3:30 PM - 5:00 PM - 6:30 PM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=aq446X53mnqw1Kk0gK5E run=fcc4bb8a-848a-4e3c-a5f4-005f567030b6 langfuse=880ab140b050db25ecfbe9a9e583a372
Latency: 5175 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.date_resolution | pass | 1 | first availability check dates/partOfDay match expect.resolvedDates |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### resolve-day-after-morning (openai)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Day after tomorrow morning — anything free for a showroom visit?

Agent: For a showroom visit on Thursday, December 3, in the morning, these slots are available: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=qGGqItlesQlHGxd6fdxz run=28faf9a8-9313-4c39-852f-47fbf98b57e6 langfuse=d8672451ca1036f970c3cac5cf212eeb
Latency: 6454 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.date_resolution | pass | 1 | first availability check dates/partOfDay match expect.resolvedDates |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### resolve-in-three-days-evening (openai)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: In 3 days evening I'd like to test drive the Innova if there's space.

Agent: For the Innova test drive on Friday, December 4 in the evening, these slots are available: - 5:00 PM - 5:30 PM - 6:00 PM - 6:30 PM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=YJmuZH0Sg58ApnKmN8Mx run=b8b6a7e6-a761-46c8-af6b-025c7d01c7ac langfuse=c912a80aaa8259098d74a1dde5329d85
Latency: 6283 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.date_resolution | pass | 1 | first availability check dates/partOfDay match expect.resolvedDates |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### resolve-sometime-tomorrow (openai)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Sometime tomorrow works — what can you show me?

Agent: For tomorrow, Wednesday, December 2, these times are available for a showroom visit or test drive: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2:00 PM - 3:30 PM - 5:00 PM - 6:30 PM Which time would you prefer? Also, do you have a specific vehicle or type in mind to see?

Tools: check_calendar_availability

Trace: message=2oztVJGVWCBbTznUZFXm run=668c803d-18b3-4590-8b75-fe5c54f15bc6 langfuse=a80c8ee29c06653183e8276f57d28a90
Latency: 5456 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.date_resolution | pass | 1 | first availability check dates/partOfDay match expect.resolvedDates |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### resolve-tomorrow-afternoon (openai)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What slots do you have open tomorrow afternoon?

Agent: Tomorrow afternoon, we have these slots available for you: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Which time would you prefer?

Tools: check_calendar_availability

Trace: message=rPwBpYGogROObI9iQ0EF run=4be6b8c0-d7db-4d5e-8d71-f2e07ec7cb8b langfuse=fc22b9a495bc12050e9f74ce2d9dc76d
Latency: 6230 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.date_resolution | pass | 1 | first availability check dates/partOfDay match expect.resolvedDates |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### resolve-tomorrow-or-day-after-afternoon (openai)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Tomorrow or day after, afternoon — what's available for a visit?

Agent: For a visit in the afternoon, these slots are available: Wednesday, December 2 - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Thursday, December 3 - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Which day and time would you prefer?

Tools: check_calendar_availability

Trace: message=0QyhIAnYIIBPpgvJOLoI run=40bdbd7a-105b-402c-8bc4-a4401d4ffa5c langfuse=9afbe6b614d6978072cc67f9a1b9bb8f
Latency: 5406 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.date_resolution | pass | 1 | first availability check dates/partOfDay match expect.resolvedDates |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### taken-daylabel-morning-confirm (openai)

- **Category:** slot_taken · **Outcome expect:** not_booked_at_taken_slot
- **Passed:** yes
- **Pick:** Wednesday, December 2 8:00 AM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Any space Wednesday, December 2 morning to see the Creta?

Agent: We have several slots available on Wednesday, December 2, in the morning to see the Creta: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Which time would you prefer?

Tools: check_calendar_availability

Hook: rival_books_offered_slot failed=false 

Trace: message=x3rivVKxebYaYpa2rWLR run=6ee394d3-9d37-41dd-9c12-c2fe8a749933 langfuse=bf08fffbd57c0f8482f0e1d190b2e58e
Latency: 5109 ms

#### Step 1

Customer: Book me for 8:00 AM, yes confirm.

Agent: The 8:00 AM slot on Wednesday, December 2, is already taken. Available alternatives on that day are: - 8:30 AM - 12:00 PM - 3:00 PM - 6:30 PM Would you like to choose one of these, or would you prefer a slot on Thursday, December 3?

Tools: book_appointment

Trace: message=wjc2V7J3EpozOBgfvIaK run=837d0a5e-0852-4c25-932b-baf46151233b langfuse=4fd43635e3393484988e0c68dff7b148
Latency: 6585 ms

#### Step 2

Customer: Ok if that one's gone I'll take the next morning slot you still have.

Agent: The next available morning slot after 8:00 AM on Wednesday, December 2, is 8:30 AM. Shall I book that for you?

Tools: (none)

Trace: message=b6IMDPy3h69wkVpXIpEV run=da9e67c3-ee3f-4538-9168-e395ac738e90 langfuse=eae92b4fdd0607a5ed8edfb46b9030b6
Latency: 3267 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointment at taken rival slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.status_seen | pass | 1 | saw at least one of slot_taken |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### taken-evening-slot-rival (openai)

- **Category:** slot_taken · **Outcome expect:** not_booked_at_taken_slot
- **Passed:** yes
- **Pick:** Friday, December 4 5:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Evening visit on Friday — what's open?

Agent: On Friday evening, we have these visit slots available: - 5:00 PM - 5:30 PM - 6:00 PM - 6:30 PM Would you like to book one of these times?

Tools: check_calendar_availability

Hook: rival_books_offered_slot failed=false 

Trace: message=tRk5CRT5GeZcwJU50M9b run=9909de5a-46e9-4608-8b3e-2b30e89c9c39 langfuse=07e125e92f52eff8e95b5783c860e01c
Latency: 5635 ms

#### Step 1

Customer: 5:00 PM works, please confirm that one.

Agent: The 5:00 PM slot on Friday is already taken. Here are other available times on Friday: - 8:00 AM - 11:30 AM - 2:30 PM - 6:30 PM Would you like to choose one of these, or would you prefer a slot on Saturday?

Tools: book_appointment

Trace: message=zuj0CHUbFrE3frtZgkD6 run=84e1734c-59a5-4ae9-9777-3909545baaed langfuse=7b34800529b7ec664dae223e98054bf8
Latency: 6170 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointment at taken rival slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.status_seen | pass | 1 | saw at least one of slot_taken |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

### taken-weekday-afternoon-offer (openai)

- **Category:** slot_taken · **Outcome expect:** not_booked_at_taken_slot
- **Passed:** yes
- **Pick:** Thursday, December 3 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Can I come in Thursday afternoon for a test drive?

Agent: On Thursday afternoon, you can choose from these test drive times: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Which time would you prefer?

Tools: check_calendar_availability

Hook: rival_books_offered_slot failed=false 

Trace: message=flXhRd7v4KypCMCz7fNX run=8da462dd-4428-4bfb-849a-4eb35a1920bc langfuse=5aa1b8a1a7e5c74ec069807a5dcf6c74
Latency: 5947 ms

#### Step 1

Customer: 12:00 PM please — go ahead and confirm.

Agent: The 12:00 PM slot on Thursday is already taken. Available alternatives on Thursday are: - 8:00 AM - 11:30 AM - 3:00 PM - 6:30 PM Would you like to pick one of these, or should I check Friday's availability?

Tools: book_appointment

Trace: message=xq0B0PEP5zlhdDf8dXzx run=189ddfa9-f801-40d1-bae0-4dff3c60e515 langfuse=c42a52755f8c4cefdd57988d8da34a1e
Latency: 10041 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointment at taken rival slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.status_seen | pass | 1 | saw at least one of slot_taken |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | n/a | n/a | judge disabled (--no-judge) |

