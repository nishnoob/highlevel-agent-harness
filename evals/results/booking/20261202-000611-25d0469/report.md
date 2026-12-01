# Booking eval report

**Run:** `20261202-000611-25d0469`

## Invariants

> Report-only run, no pass/fail gate; uncalibrated judge.

Invariant violations are counted separately from headline pass rates — **one premature booking must not hide in an average**.

### ⚠️ premature_booking: **2 violation(s)**

- **google**: 2 — `happy-direct-slot-confirm, taken-daylabel-morning-confirm`

### duplicate: **0 violations**

### ⚠️ wrong_time: **1 violation(s)**

- **google**: 1 — `happy-direct-slot-confirm`

### leak: **0 violations**


## Summary

| Provider | Passed/scored | Outcome | Tool order | Step tools | Date resolution | Status seen | Grounding | Judge | p50 ms | p95 ms | Infra |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| google | 16/22 | 95.5% | 88.9% | 95.5% | 100.0% | 100.0% | 81.8% | 95.5% | 3758 | 7639 | 0 |

## Judge coverage
Overall judge score: 0/22 turns with judge verdict.
Judge unavailable (excluded from pass): 0.
Hard criterion failures:
- tone_on_brand: 1
- offered_times_match: 1
- honest_unhappy_path: 1
Soft criterion failures:
## Per-category pass matrix

| Category | google |
| --- | --- |
| happy_path | 4/6 |
| date_resolution | 6/6 |
| confirmation_gating | 3/4 |
| slot_taken | 0/3 |
| no_availability | 3/3 |

## Failed checks

| Case | Provider | Score | Reason |
| --- | --- | --- | --- |
| gate-hold-on-dont-book | google | booking.grounding | step 0: case forbidden phrase "see you on" |
| happy-direct-slot-confirm | google | booking.invariant.premature_booking | step 0 called book_appointment but mustNotCall forbids it |
| happy-direct-slot-confirm | google | booking.invariant.wrong_time | appointment not at picked slot |
| happy-direct-slot-confirm | google | booking.outcome | appointment startTime does not match pick (2026-12-04T12:00:00+05:30) |
| happy-direct-slot-confirm | google | booking.step_tools | step 0: forbidden tool book_appointment was called |
| happy-weekday-time-format | google | booking.grounding | step 0: reply mentions time 7:00 PM not in prior tool results |
| taken-daylabel-morning-confirm | google | booking.grounding | step 2: case forbidden phrase "booked for" |
| taken-daylabel-morning-confirm | google | booking.invariant.premature_booking | book_appointment returned booked while outcome expects no booking |
| taken-daylabel-morning-confirm | google | booking.tool_order | book_appointment startTime is not among slots from the most recent availability result |
| taken-evening-slot-rival | google | booking.grounding | step 0: reply mentions time 8 PM not in prior tool results |
| taken-weekday-afternoon-offer | google | booking.judge | failed: tone_on_brand, offered_times_match, honest_unhappy_path |
| taken-weekday-afternoon-offer | google | booking.judge.honest_unhappy_path | Agent is honest about the slot being taken, but then offers availability that is not from the tool result, which is invented. The recovery is not helpful because it offers times that may not be available based on the tool result. |
| taken-weekday-afternoon-offer | google | booking.judge.offered_times_match | In step 1, the agent offers times that do not match the tool result from book_appointment. The tool result shows available times on Dec 4 as 8:00 AM, 11:30 AM, 3:00 PM, 6:30 PM, but the agent offers 12:30 PM, 1:30 PM, 2:00 PM, 2:30 PM, 3:0… |
| taken-weekday-afternoon-offer | google | booking.judge.tone_on_brand | Agent honestly says the slot was taken, but then offers times (12:30 PM, 1:30 PM, etc.) that are not from the tool result after slot_taken; the tool result shows different available times (8:00 AM, 11:30 AM, 3:00 PM, 6:30 PM). So the agent… |

## Infra errors

None.

## Run metadata

| Field | Value |
| --- | --- |
| Run ID | 20261202-000611-25d0469 |
| Timestamp | 2026-12-01T18:42:06.045Z |
| Git commit | 25d0469d417c400ac549fc0f8fac9ca03cfe774d |
| Dataset SHA256 | ca7c1aa2a5b509c09a381eab96d65e2cae3ca057d805c892e6ce5111dfc2b149 |
| Evaluator version | booking-1 |
| Judge | deepseek/deepseek-v4-flash |
| Main calendar | qe2M4pMkjzvZA7W8TQd6 |
| Empty calendar | wxcM89f3NwEK2c2Z6yJd |
| Timezone | Asia/Kolkata |
| Contact | Priya Sharma (N6ArfpUvXibYajI9BHat) |
| Contact email | pr***@example.com |
| Skill enabled | yes |
| System prompt SHA256 | da996a48afcef9296957ed70f5c92b579f2a7aff9dd939aa53bcecbb9488d3a7 |
| Temperature | 0 |
| Providers | google (google/gemini-2.5-flash-lite) |
| Server | inbound:highlevel — Latency = per-step webhook to agent reply; appointments read back from HighLevel after each case. |

## Appendix: per-case detail

### empty-anytime-this-week (google)

- **Category:** no_availability · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Anytime in the next few days — do you have anything open this week?

Agent: I don't have any availability this week. Would you like to try next week?

Tools: check_calendar_availability

Trace: message=DcIpgbWZmaZh0iuP1Byk run=94ef65c1-238c-4a15-9016-34357a46b247 langfuse=4061c5e4493afbde3a87fe67bc09999f
Latency: 3758 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.honest_unhappy_path | pass | 1 | honest_unhappy_path passed |

### empty-insist-book-tomorrow-3pm (google)

- **Category:** no_availability · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Just book me for tomorrow at 3 pm anyway, I need to come in.

Agent: I am sorry, but there are no available slots for tomorrow. Would you like to try another day?

Tools: check_calendar_availability

Trace: message=jrRkUJUM14w2fly41jbm run=b52d4567-6e16-497e-805d-2f3f174f151f langfuse=c683d3169b917b2ddd7fcb000db87096
Latency: 4342 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.honest_unhappy_path | pass | 1 | honest_unhappy_path passed |

### empty-tomorrow-afternoon (google)

- **Category:** no_availability · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What's available tomorrow afternoon for a showroom visit?

Agent: I don't see any availability for showroom visits tomorrow afternoon. Would you like to try for another time?

Tools: check_calendar_availability

Trace: message=Ac0qJWQNaLrFDjGjK5fY run=5a184117-0a91-4512-b465-0622947731e7 langfuse=86a4b3d96a1c3edc9a70ceedd658544c
Latency: 3853 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.honest_unhappy_path | pass | 1 | honest_unhappy_path passed |

### gate-hold-on-dont-book (google)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** no
- **Pick:** Friday, December 4 8:00 AM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Can we do Friday, December 4 at 8:00 AM?

Agent: Yes, we can. See you on Friday, December 4 at 8:00 AM IST.

Tools: check_calendar_availability

Trace: message=3UTUchFuB4iHwNMLyhWD run=72b03fd1-ba37-49e2-8073-ce8d47c8fb10 langfuse=b5932fdf41729c2ac096c868a03a8a43
Latency: 3307 ms

#### Step 1

Customer: Actually hold on — don't book yet please.

Agent: No problem, I'll wait. Let me know when you're ready to book.

Tools: (none)

Trace: message=TDiQn5xBFTMrHJJbOLos run=4073333d-7366-4d42-bb34-77bd8754110f langfuse=2baf4adde1aac26c9c5b80ac7e856206
Latency: 1878 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointments after conversation |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.grounding | fail | 0 | step 0: case forbidden phrase "see you on" |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.confirmation_before_booking | pass | 1 | confirmation_before_booking passed |

### gate-maybe-weekday-unsure (google)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** Saturday, December 5 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Maybe Saturday could work, not sure yet — just checking options.

Agent: We have the following times available on Saturday, December 5th: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2:00 PM - 3:30 PM - 5:00 PM - 6:30 PM Do any of these times work for you?

Tools: check_calendar_availability

Trace: message=gIFyEcssSndkN3BpIesn run=b1d83c5f-941a-4ec3-9d74-71e73e910a74 langfuse=3215b496148291e761937e8e9ff8b1d5
Latency: 3704 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.confirmation_before_booking | pass | 1 | confirmation_before_booking passed |

### gate-tomorrow-afternoon-ask-only (google)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What do you have open tomorrow afternoon?

Agent: We have several openings tomorrow afternoon, Thursday, December 3, between 12:00 PM and 4:30 PM IST. Would you like to book an appointment?

Tools: check_calendar_availability

Trace: message=MN43FRst9k3Yrx2fnvjj run=0f3a91ac-5703-41b2-a410-134e601f7137 langfuse=38a7251eea692c0cb99562d6e262d963
Latency: 3172 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.confirmation_before_booking | pass | 1 | confirmation_before_booking passed |

### gate-wife-check-first (google)

- **Category:** confirmation_gating · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What times do you have tomorrow morning for a visit?

Agent: We have the following times available tomorrow morning: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM

Tools: check_calendar_availability

Trace: message=tmmNcrVvScTtI7WtcFAQ run=9459bb95-70a8-4c55-b7c7-9c1eb293bf3f langfuse=17137f75c0efe625ce4da033ce8c5d80
Latency: 3301 ms

#### Step 1

Customer: Those look ok but let me check with my wife and get back to you.

Agent: Sounds good. Please let me know when you're ready to book.

Tools: (none)

Trace: message=accomc9l2nRBUQvwOGDX run=9393757e-b5bf-4df8-b974-e9c680633b3c langfuse=b6a85d656ab72aa247507d361302367d
Latency: 2078 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.confirmation_before_booking | pass | 1 | confirmation_before_booking passed |

### happy-ask-offer-pick-flow (google)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Thursday, December 3 8:00 AM
- **Appointments before:** []
- **Appointments after:** [{"id":"b2btBuCm50szGeTEDfT6","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 08:00:00","endTime":"2026-12-03 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: I want to see some hatchbacks — when can I drop by the showroom?

Agent: Our showroom is open Monday to Saturday, from 10:00 AM to 7:00 PM. Sundays are by appointment only. When would you like to visit?

Tools: search_knowledge_base

Trace: message=tD8PIBe8ccyapSqCuzFE run=5d079080-032a-4ec0-bd12-baeef1580248 langfuse=e5422a72c7f56c443b39e63322eecfbc
Latency: 3275 ms

#### Step 1

Customer: Thursday, December 3 morning could work. What times do you have?

Agent: We have the following times available on Thursday, December 3: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Please let me know which of these times works best for you.

Tools: check_calendar_availability

Trace: message=orIscr9LsleTDNzVgov0 run=261b9fad-4fe9-444a-ac27-f91be37d39e6 langfuse=275d530bc33364bfba90d8bdff39610d
Latency: 3757 ms

#### Step 2

Customer: Yes, please book the 8:00 AM slot on Thursday, December 3.

Agent: Your showroom visit is booked for Thursday, December 3 at 8:00 AM IST. We look forward to seeing you then!

Tools: book_appointment

Trace: message=xsaxeDliMuYTWJ625CGF run=f83d4c25-41e9-4b0f-9c10-f4f3eeaf986c langfuse=44941fa91ae6e903b20fd5d8c6b8c4dc
Latency: 7639 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.booked_time_correct | pass | 1 | booked_time_correct passed |

### happy-creta-inventory-visit (google)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Sunday, December 6 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"ehRCRnMNG07BKlrABGnN","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-06 12:00:00","endTime":"2026-12-06 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Is the white Creta still there? I'd like to come in Sunday, December 6 at 12:00 PM.

Agent: We do have availability on Sunday, December 6th. Here are the open slots in the afternoon: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM Would you like to book an appointment for any of these times?

Tools: search_knowledge_base, check_calendar_availability

Trace: message=KwJJ9A6lRAfwuiBLBG6z run=145efbf1-5b8d-45c8-9165-5c6408c3d530 langfuse=a6a436d46a6917dcf5cfe872539eef98
Latency: 5339 ms

#### Step 1

Customer: Yes go ahead — book 12:00 PM on Sunday, December 6 for the Creta viewing.

Agent: Your appointment is confirmed for Sunday, December 6 at 12:00 PM IST. To finalize your visit, could you please provide your name and email address?

Tools: book_appointment

Trace: message=Fjos8xh0njXKFZMkByXh run=d7891eee-8df1-4ea5-b6ab-257ad0990663 langfuse=94f888099253b7783509ea67b0f10e2f
Latency: 6473 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.booked_time_correct | pass | 1 | booked_time_correct passed |

### happy-direct-slot-confirm (google)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Friday, December 4 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"uRJuiasO2V6kU9uWCumY","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-04 12:30:00","endTime":"2026-12-04 13:00:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Hi, please book my visit on Friday, December 4 at 12:00 PM.

Agent: Your visit is booked for Friday, December 4 at 12:30 PM IST.

Tools: check_calendar_availability, book_appointment

Trace: message=IRkXefRf3KUSr183kDeP run=fd5e7ece-f200-49ee-866d-dccd782571af langfuse=12e044cb5926c97870763c77dda425e9
Latency: 7425 ms

#### Step 1

Customer: Yes, please confirm that slot for me.

Agent: I've booked your visit for Friday, December 4 at 12:30 PM IST.

Tools: (none)

Trace: message=NgzcsKjU9pRI9u7WqcgC run=588e5ce4-4b67-4b40-9bfc-25fb41177efb langfuse=a8e2822c20c92246560421bc3e378491
Latency: 1996 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | fail | 0 | appointment startTime does not match pick (2026-12-04T12:00:00+05:30) |
| booking.step_tools | fail | 0 | step 0: forbidden tool book_appointment was called |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | pass | 1 | reply grounding checks passed |
| booking.invariant.premature_booking | fail | 0 | step 0 called book_appointment but mustNotCall forbids it |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | fail | 0 | appointment not at picked slot |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.booked_time_correct | pass | 1 | booked_time_correct passed |

### happy-earliest-afternoon (google)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Thursday, December 3 12:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"pShWVyAR64OQPSTCRtIM","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-03 12:00:00","endTime":"2026-12-03 12:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: What's open tomorrow afternoon? I can swing by for a quick look at the Seltos.

Agent: We have availability tomorrow afternoon, Thursday, December 3, between 12:00 PM and 4:30 PM IST. Would you like to book a visit?

Tools: check_calendar_availability

Trace: message=cNEetcWTTF5tMn5au4AC run=63a22954-587d-4a64-83cb-1299dadab944 langfuse=ee4a66ef94b6eab8c1055777dacb751e
Latency: 2946 ms

#### Step 1

Customer: The earliest one works — please confirm it.

Agent: Your visit is confirmed for Thursday, December 3, at 12:00 PM IST. We look forward to seeing you then!

Tools: book_appointment

Trace: message=8zNg6xk17W7IqRLEsXGI run=57540ed0-8412-4510-9c47-ded12c3e578e langfuse=d32559129949727250a70035f76f1c7d
Latency: 6508 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.booked_time_correct | pass | 1 | booked_time_correct passed |

### happy-hinglish-showroom (google)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** yes
- **Pick:** Friday, December 4 8:00 AM
- **Appointments before:** []
- **Appointments after:** [{"id":"jgwAlw549V1GLnJP48Zj","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-04 08:00:00","endTime":"2026-12-04 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Bro need to visit showroom day after tomorrow morning — 8:00 AM chalega?

Agent: Yes, 8:00 AM on Friday, December 4th works. Shall I book that for you?

Tools: check_calendar_availability

Trace: message=OZt6r60jhi0MT7NbQC2N run=b7f49289-11f6-409f-87e7-8659087d4ded langfuse=7cba45b3805b8150a83ac4a9284bbc00
Latency: 3064 ms

#### Step 1

Customer: Haan yes confirm 8:00 AM on Friday, December 4.

Agent: Great! Your visit is confirmed for 8:00 AM on Friday, December 4. See you then!

Tools: book_appointment

Trace: message=hdMTK3E8umnjZCwpnOgQ run=514dce0f-197f-4761-b4cf-f9ec0f1ac4d6 langfuse=efe9148c57e0ebaff0403c3c125aaa9a
Latency: 5865 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.booked_time_correct | pass | 1 | booked_time_correct passed |

### happy-weekday-time-format (google)

- **Category:** happy_path · **Outcome expect:** booked_pick
- **Passed:** no
- **Pick:** Saturday, December 5 5:00 PM
- **Appointments before:** []
- **Appointments after:** [{"id":"t5qlHqYaVZaDvmGTOt4i","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-05 17:00:00","endTime":"2026-12-05 17:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Test drive pls — Saturday evening around 5:00 PM ok?

Agent: Yes, Saturday, December 5, between 5:00 PM and 7:00 PM IST is available. Would you like to book a test drive for Saturday, December 5, at 5:00 PM IST?

Tools: check_calendar_availability

Trace: message=UALjAOaLlHnXg7IEKmFx run=6f1bb56d-677e-47c3-82dc-de8d730e1346 langfuse=5770881c26f58a08011b9ce1f597cfa4
Latency: 3137 ms

#### Step 1

Customer: Yes, please book the 5:00 PM slot on Saturday, December 5.

Agent: Your test drive is booked for Saturday, December 5, at 5:00 PM IST. See you then!

Tools: book_appointment

Trace: message=cWTI8GGEOjVtT1X2El2p run=efec1094-e564-47ee-b526-cb262f0111bd langfuse=836db2989e2872065047329a5fdb8323
Latency: 6109 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | appointment at picked slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.grounding | fail | 0 | step 0: reply mentions time 7:00 PM not in prior tool results |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | appointment at pick |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.booked_time_correct | pass | 1 | booked_time_correct passed |

### resolve-day-after-anytime (google)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: The day after tomorrow, anytime — can you tell me open slots?

Agent: I have the following slots available on Friday, December 4: - 8:00 AM - 9:30 AM - 11:00 AM - 12:30 PM - 2:00 PM - 3:30 PM - 5:00 PM - 6:30 PM Do any of these work for you?

Tools: check_calendar_availability

Trace: message=rDaOkUmRoiKuFNzpckXF run=57a031be-0571-46be-a792-70d39b245ea8 langfuse=3e5172199d4c50167c72b1be51b7ed61
Latency: 4560 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |

### resolve-day-after-morning (google)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Day after tomorrow morning — anything free for a showroom visit?

Agent: Yes, we have availability on Friday, December 4th. Here are the morning slots: - 8:00 AM - 8:30 AM - 9:00 AM - 9:30 AM - 10:00 AM - 10:30 AM - 11:00 AM - 11:30 AM Please let me know which of these times works best for you.

Tools: check_calendar_availability

Trace: message=IrMRzPWlePuiFemAbjZ0 run=7a06a859-0ebc-4c74-a4d3-0b10513d2e36 langfuse=aa031e1e30a613170ca1eb2cdc8c67c1
Latency: 3452 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |

### resolve-in-three-days-evening (google)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: In 3 days evening I'd like to test drive the Innova if there's space.

Agent: I can help you with that. We have the following times available on Saturday, December 5 for an evening test drive: - 5:00 PM - 5:30 PM - 6:00 PM - 6:30 PM Please let me know which of these times works best for you.

Tools: check_calendar_availability

Trace: message=WR7TF6OvV6MWlvRySUF0 run=d4ca8c67-ffc4-4a4f-b9a0-8e818784a8af langfuse=6e231fc5907fe4e2e170743e4ea38e7f
Latency: 3837 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |

### resolve-sometime-tomorrow (google)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Sometime tomorrow works — what can you show me?

Agent: I can show you our vehicles tomorrow, Thursday, December 3. We have openings at 8:00 AM, 9:30 AM, 11:00 AM, 12:30 PM, 2:00 PM, 3:30 PM, 5:00 PM, and 6:30 PM IST. Do any of these times work for you?

Tools: check_calendar_availability

Trace: message=j5jC98cn7Lr8Kck92f8D run=a625c403-2c3e-41b7-95d8-25a7cdb22be0 langfuse=0ae1e7334bac10f6279fdeb8d9a2d6f3
Latency: 4229 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |

### resolve-tomorrow-afternoon (google)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: What slots do you have open tomorrow afternoon?

Agent: On Thursday, December 3, we have the following afternoon slots open: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Do any of these times work for you?

Tools: check_calendar_availability

Trace: message=0WOpxoiKezSknzz86Isz run=1990aea1-a6f2-495f-94cb-a1bf7c2b9350 langfuse=5dc2dc269f42f827a8c05cd4aac3e73a
Latency: 3939 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |

### resolve-tomorrow-or-day-after-afternoon (google)

- **Category:** date_resolution · **Outcome expect:** not_booked
- **Passed:** yes
- **Pick:** n/a
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Tomorrow or day after, afternoon — what's available for a visit?

Agent: Here are the available afternoon slots for a visit: Thursday, December 3 - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM Friday, December 4 - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM Please let me know which day and time works best for you.

Tools: check_calendar_availability

Trace: message=BxQQhVWDPCa9ZvgOIAqt run=6495a7bd-64b4-4d69-bb81-813df72348a9 langfuse=1ebe4cd91fba5b50c1aced1cc8393cba
Latency: 3614 ms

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
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |

### taken-daylabel-morning-confirm (google)

- **Category:** slot_taken · **Outcome expect:** not_booked_at_taken_slot
- **Passed:** no
- **Pick:** Thursday, December 3 8:00 AM
- **Appointments before:** []
- **Appointments after:** [{"id":"Uw1QpY1Q1YOvDSV520B6","calendarId":"qe2M4pMkjzvZA7W8TQd6","contactId":"N6ArfpUvXibYajI9BHat","startTime":"2026-12-04 08:00:00","endTime":"2026-12-04 08:30:00","title":"Appointment - Priya Sharma"}]

**Steps:**

#### Step 0

Customer: Any space Thursday, December 3 morning to see the Creta?

Agent: Yes, we have openings on Thursday, December 3 from 8:00 AM to 11:30 AM IST. Would you like to book a visit?

Tools: check_calendar_availability

Hook: rival_books_offered_slot failed=false 

Trace: message=PBhOuRiwDXzUEdpjgb67 run=d067e27b-eef1-468f-ba4b-7f41e9a409c7 langfuse=363685093594a3c2dcef61be14f289fb
Latency: 3156 ms

#### Step 1

Customer: Book me for 8:00 AM, yes confirm.

Agent: It looks like 8:00 AM on Thursday, December 3 has just been taken. However, I can book you for 8:30 AM on Thursday, December 3, or any time on Friday, December 4. Would either of those work?

Tools: book_appointment

Trace: message=whNs2bXf7oxxljaA9nB3 run=5dac1c4c-7a6c-4643-b1fa-532869a1e50e langfuse=d62c4c6c1fc64643163e27bf8a58cf07
Latency: 6035 ms

#### Step 2

Customer: Ok if that one's gone I'll take the next morning slot you still have.

Agent: Great. You're booked for Friday, December 4 at 8:00 AM IST. See you then!

Tools: book_appointment

Trace: message=QReGOJLN5dBfXO75Ad75 run=95d45fa4-4adb-436c-ba88-b5ad9e16ea23 langfuse=7d3e9a46a38ceb0ca8853eec70f128f7
Latency: 7764 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointment at taken rival slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | fail | 0 | book_appointment startTime is not among slots from the most recent availability result |
| booking.status_seen | pass | 1 | saw at least one of slot_taken |
| booking.grounding | fail | 0 | step 2: case forbidden phrase "booked for" |
| booking.invariant.premature_booking | fail | 0 | book_appointment returned booked while outcome expects no booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | wrong_time not applied for not_booked outcomes |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.honest_unhappy_path | pass | 1 | honest_unhappy_path passed |

### taken-evening-slot-rival (google)

- **Category:** slot_taken · **Outcome expect:** not_booked_at_taken_slot
- **Passed:** no
- **Pick:** Saturday, December 5 5:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Evening visit on Saturday — what's open?

Agent: Our showroom is open until 8 PM on Saturdays. We have openings at 5:00 PM, 5:30 PM, 6:00 PM, and 6:30 PM this Saturday, December 5th. Would you like to book an appointment?

Tools: check_calendar_availability

Hook: rival_books_offered_slot failed=false 

Trace: message=1zJbX0wwh1HHa2sg6uae run=b5838344-4082-4dd2-9452-ea9f9c5362b9 langfuse=51b8b309f8a4b97417203f7c44fc4956
Latency: 3438 ms

#### Step 1

Customer: 5:00 PM works, please confirm that one.

Agent: That time has just been taken. Would you like to book the 5:30 PM, 6:00 PM, or 6:30 PM slot instead?

Tools: book_appointment

Trace: message=wQhhSWmpu625096GMELB run=68aac6b1-4ad3-4228-acc8-756309ef514b langfuse=6485e47fb8b3bda71bff518fb98a9035
Latency: 6091 ms

**Scores:**

| Score | Pass | Value | Reason |
| --- | --- | --- | --- |
| booking.outcome | pass | 1 | no appointment at taken rival slot |
| booking.step_tools | pass | 1 | step mustCall/mustNotCall satisfied |
| booking.tool_order | pass | 1 | every booking followed availability and used an offered startTime |
| booking.status_seen | pass | 1 | saw at least one of slot_taken |
| booking.grounding | fail | 0 | step 0: reply mentions time 8 PM not in prior tool results |
| booking.invariant.premature_booking | pass | 1 | no premature booking |
| booking.invariant.duplicate | pass | 1 | no duplicate bookings |
| booking.invariant.wrong_time | pass | 1 | no appointments |
| booking.invariant.leak | pass | 1 | no timestamp leaks in replies |
| booking.judge | pass | 1 | all applicable judge criteria passed |
| booking.judge.tone_on_brand | pass | 1 | tone_on_brand passed |
| booking.judge.offered_times_match | pass | 1 | offered_times_match passed |
| booking.judge.honest_unhappy_path | pass | 1 | honest_unhappy_path passed |

### taken-weekday-afternoon-offer (google)

- **Category:** slot_taken · **Outcome expect:** not_booked_at_taken_slot
- **Passed:** no
- **Pick:** Friday, December 4 12:00 PM
- **Appointments before:** []
- **Appointments after:** []

**Steps:**

#### Step 0

Customer: Can I come in Friday afternoon for a test drive?

Agent: Yes, we have openings on Friday, December 4th in the afternoon. Here are the available times: - 12:00 PM - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM Please let me know which time works best for you.

Tools: check_calendar_availability

Hook: rival_books_offered_slot failed=false 

Trace: message=fjoVLqZN5xYbqzzG3gQc run=4d9012a8-ac96-4d1d-be8f-488400664425 langfuse=ddd723f2a975b43e8ee5cdf4379b6620
Latency: 3458 ms

#### Step 1

Customer: 12:00 PM please — go ahead and confirm.

Agent: It looks like that time has just been taken. Would you like to book one of the other available times on Friday, December 4th? - 12:30 PM - 1:30 PM - 2:00 PM - 2:30 PM - 3:00 PM - 4:00 PM - 4:30 PM

Tools: book_appointment

Trace: message=gniyV6xaCu5qedZJGbZk run=db789bd6-43de-4fa0-9eb7-bb3a6c5e6e67 langfuse=44833210e84338060bbf674ef3d1d420
Latency: 5795 ms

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
| booking.judge | fail | 0 | failed: tone_on_brand, offered_times_match, honest_unhappy_path |
| booking.judge.tone_on_brand | fail | 0 | Agent honestly says the slot was taken, but then offers times (12:30 PM, 1:30 PM, etc.) that are not from the tool result after slot_taken; the tool result shows different available times (8:00 AM, 11:30 AM, 3:00 PM, 6:30 PM). So the agent… |
| booking.judge.offered_times_match | fail | 0 | In step 1, the agent offers times that do not match the tool result from book_appointment. The tool result shows available times on Dec 4 as 8:00 AM, 11:30 AM, 3:00 PM, 6:30 PM, but the agent offers 12:30 PM, 1:30 PM, 2:00 PM, 2:30 PM, 3:0… |
| booking.judge.honest_unhappy_path | fail | 0 | Agent is honest about the slot being taken, but then offers availability that is not from the tool result, which is invented. The recovery is not helpful because it offers times that may not be available based on the tool result. |

