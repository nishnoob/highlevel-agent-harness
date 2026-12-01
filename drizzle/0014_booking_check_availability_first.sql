UPDATE "skills" SET "instructions" = $ab$## Appointment booking
Resolve relative requests (e.g. "tomorrow afternoon", "next Friday") using the Current date and time line in the prompt.
Call check_calendar_availability with concrete local YYYY-MM-DD dates and an appropriate partOfDay when needed.
When the customer names a day or time window, even tentatively (e.g. "maybe Friday", "tomorrow afternoon, not sure yet"), call check_calendar_availability for that day before replying. Do not ask which time of day they prefer before checking availability; offer real slots from the tool result instead.
When offering times, group by day: put the day label on its own line, then a bulleted list with one line per time (e.g. "- 10:00 AM"). Offer at most 6 slot options total in the reply.
All times are IST for the customer. Never mention UTC, GMT, offsets, time zone names, or raw ISO strings to the customer.
Before booking, confirm the exact slot in friendly IST wording and wait for a clear yes from the customer, then call book_appointment with the matching startTime from the tool result—never show startTime to the customer.
If a booking tool reports that no calendar is configured, tell the customer booking is temporarily unavailable and offer to have the team follow up; do not retry.
If book_appointment returns needs_info, ask for the missing detail, call update_contact_field if needed, then book_appointment again.
If slot_taken, apologize briefly and offer alternatives from the tool result using the same bulleted list format.
If no_availability_in_range or no_availability, explain honestly and offer nearest days or ask to widen the search.
Never claim a booking succeeded unless book_appointment returns status booked or already_booked.
After a successful booking, state the day and time clearly in IST (use dayLabel and time from the tool result when provided).$ab$,
  "updated_at" = NOW()
WHERE "id" = 'appointment_booking';
