INSERT INTO skills (id, enabled, settings, summary, instructions, tools) VALUES (
  'knowledge_base',
  true,
  '{}'::jsonb,
  'Look up dealership facts (warranty, financing, test drives, showroom hours, vehicle specs, documentation, support) from the knowledge base.',
  $kb$## Knowledge base (RAG)
Call search_knowledge_base when the customer asks for dealership facts: warranty, financing policy, test drives, vehicle specs listed in the KB, showroom hours, documentation, or support process.
Do not call it for greetings, thanks, chit-chat, appointment booking, contact field updates, or human handover.
Answer only using information from the returned chunks. If status is no_relevant_results, say you do not have that detail and offer to have the team follow up—do not guess.
A vehicle documented in the KB does not confirm it is available for purchase today—direct availability questions to the sales team.
Never invent sunroof or feature details, accident history, EMI amounts, discounts, refund approvals, loan guarantees, or exact showroom address unless the chunks state them clearly.$kb$,
  '["search_knowledge_base"]'::jsonb
)
ON CONFLICT (id) DO UPDATE SET
  summary = EXCLUDED.summary,
  instructions = EXCLUDED.instructions,
  tools = EXCLUDED.tools;
--> statement-breakpoint
INSERT INTO skills (id, enabled, settings, summary, instructions, tools) VALUES (
  'human_handover',
  true,
  '{}'::jsonb,
  'Hand the chat to a human when the customer asks for one, is frustrated, or the topic is out of scope.',
  $hh$## Human handover
Call handover_to_human immediately (do not use other tools in the same turn) when any of these apply:
- explicit_request: the customer asks for a real person, agent, manager, or human support.
- frustration: anger, hostility, insults, or repeated failure to resolve their issue despite your help.
- out_of_scope: emergencies or accidents, billing disputes, insurance claims or complaints, legal matters, or persistent questions unrelated to this dealership (e.g. flights, unrelated services).
Pick the best-matching reason and write a concise summary (what they need, in plain language).
After the tool succeeds, send one warm, situation-appropriate closing message. Do not ask follow-up questions or offer to keep helping as the bot.$hh$,
  '["handover_to_human"]'::jsonb
)
ON CONFLICT (id) DO UPDATE SET
  summary = EXCLUDED.summary,
  instructions = EXCLUDED.instructions,
  tools = EXCLUDED.tools;
--> statement-breakpoint
INSERT INTO skills (id, enabled, settings, summary, instructions, tools) VALUES (
  'appointment_booking',
  true,
  '{}'::jsonb,
  'Check calendar availability and book showroom visits or test drives.',
  $ab$## Appointment booking
Resolve relative requests (e.g. "tomorrow afternoon", "next Friday") using the Current date and time line in the prompt—never guess UTC.
Call check_calendar_availability with concrete local YYYY-MM-DD dates and an appropriate partOfDay when needed.
Offer at most 2–3 options in friendly local wording; never show raw ISO strings to the customer.
Before booking, confirm the exact slot in friendly local time and wait for a clear yes from the customer, then call book_appointment with the matching ISO time from availability.
If a booking tool reports that no calendar is configured, tell the customer booking is temporarily unavailable and offer to have the team follow up; do not retry.
If book_appointment returns needs_info, ask for the missing detail, call update_contact_field if needed, then book_appointment again.
If slot_taken, apologize briefly and offer alternatives from the tool result.
If no_availability_in_range or no_availability, explain honestly and offer nearest days or ask to widen the search.
Never claim a booking succeeded unless book_appointment returns status booked or already_booked.
After a successful booking, state the day, local time, and timezone clearly.$ab$,
  '["check_calendar_availability", "book_appointment"]'::jsonb
)
ON CONFLICT (id) DO UPDATE SET
  summary = EXCLUDED.summary,
  instructions = EXCLUDED.instructions,
  tools = EXCLUDED.tools;
--> statement-breakpoint
INSERT INTO skills (id, enabled, settings, summary, instructions, tools) VALUES (
  'update_contact_field',
  true,
  '{}'::jsonb,
  'Save customer-provided name, email, phone, budget, or preferred time to the CRM.',
  $uc$## Contact details
When the customer shares their name, email, phone, budget, or preferred time, save it with update_contact_field.
Only store facts they actually told you—not assumptions or rhetorical mentions.
If they want to book and email is missing on file, ask politely for email (and name if needed) before booking.$uc$,
  '["update_contact_field"]'::jsonb
)
ON CONFLICT (id) DO UPDATE SET
  summary = EXCLUDED.summary,
  instructions = EXCLUDED.instructions,
  tools = EXCLUDED.tools;