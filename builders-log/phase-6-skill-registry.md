# 2026-11-30 / 01 — Phase 6 first: skills registry and appointment booking

## Goal

Do Phase 6 of the [harness plan](highlevel-agent-harness-plan.md) before Phase 5. The requirement: book appointments with the
HighLevel Calendars public APIs. Fetch free slots for a calendar, offer them to the customer, handle their pick (including relative
asks like "tomorrow afternoon"), and create the appointment against the contact. Handle no availability and slot-taken races
gracefully. The skills must sit in an extensible registry that the config dashboard lists and configures.

The working plan for this slice is `~/.cursor/plans/skills_registry_and_booking_5a28166c.plan.md`.

## Design decisions

- **No separate planner or intent extraction.** The AI SDK tool loop already picks tools, reads results, and adapts (for example,
  a slot taken between check and book). A planner cannot cross a turn boundary, and most booking steps need the customer's answer.
  Deterministic multi-step logic lives inside compound tools instead, and ordering is enforced in code with `prepareStep`.
- **Only the final step's text reaches the customer.** The runner used to join text from every step, so a "Let me check..." before a
  tool call would have been sent along with the answer. This was a runner bug, not a planning problem.
- **Tool results are replayed in the window.** This reverses the plan's "skill outcomes are not replayed" line. The model keeps exact
  slot times and appointment IDs, and a booking whose reply failed to send is not forgotten. The results live on the agent's message
  row (`messages.parts`), not in a separate table, so the reply and its tool data are written in one transaction and the 50-message
  window never splits a tool call from its result.
- **Two registries.** A tool is one callable action. A skill is a named capability that declares the tools it uses
  (`tools: ["check_calendar_availability", "book_appointment"]`). A tool can belong to several skills. Registering a skill that names
  an unknown tool throws at startup.
- **Turn-scoped IDs never come from the model.** `locationId`, `contactId`, `calendarId`, and the timezone reach each tool through AI
  SDK 7 `toolsContext`.
- **Confirm before booking** is the default, as a skill setting.
- **Custom user-defined tools are out of scope.** Adding a skill means one code file plus registration. The dashboard lists
  registered skills and lets the user toggle and configure them.

## What was built

- **Calendar client** (`src/lib/crm/calendars.ts`): `listCalendars`, `getCalendar`, `getCalendarFreeSlots`, `createAppointment`
  (tagged `created`, `conflict`, or `error`), `listContactAppointments`, and `getLocationTimezone`. Every request goes through
  `withSpan`. `src/lib/crm/contacts.ts` gained `updateContact` and a cached `getLocationCustomFields`.
- **Registries** (`src/lib/skills/`): `types.ts`, `tool-registry.ts`, `registry.ts` (`registerSkill`, `listSkills`,
  `resolveForTurn`), and `index.ts` (`ensureSkillsRegistered`). `resolveForTurn` loads skill state from Postgres, validates settings
  with each skill's Zod schema, and returns `tools`, `activeTools`, `toolsContext`, the skills' prompt fragments, the business
  timezone, and a `prepareStep`. Each tool call is a `tool.<name>` span, and errors come back as `{ status: "error" }` instead of
  throwing.
- **Tools** (`src/lib/skills/tools/`):
  - `check_calendar_availability`: local dates plus part of day. Caps the result at 5 days and 8 times per day. Widens up to the
    search horizon when the range is empty and returns the nearest open days.
  - `book_appointment`: checks the contact has a name and email (`needs_info`), checks for the same slot already booked
    (`already_booked`), re-checks live availability, creates the appointment, and returns `slot_taken` with alternatives on a
    conflict.
  - `update_contact_field`: standard fields, plus budget and preferred time through custom-field lookup.
- **Skills:** `appointment_booking` (settings: calendar, timezone, search horizon, confirm before booking) and `update_contact_field`.
- **Ordering guard:** `book_appointment.requires = ["check_calendar_availability"]`. `prepareStep` removes it from `activeTools` until
  an availability result exists in this turn or in replayed history.
- **Runner** (`src/lib/llm/runner.ts`): accepts `tools`, `activeTools`, `toolsContext`, `prepareStep`, and `instructionsSuffix`.
  Returns the final step's text and the turn's `responseMessages`.
- **Harness** (`src/lib/harness/run-turn.ts`): resolves skills per turn, appends a current date and time line in the business
  timezone plus the skill instructions, and saves `responseMessages` as `parts` when the turn used tools.
- **Storage and replay:** migration `0003_parts_and_skills.sql` adds `messages.parts` (JSONB) and the `skills` table (`id`,
  `enabled`, `settings`, `updated_at`). `recordAgentReply` writes `parts`. The assembler expands stored parts into model messages,
  and `normalizeHistoryToModelMessages` keeps tool messages intact and trims leading non-user messages.
- **Dashboard:** `GET /api/skills`, `PATCH /api/skills/[id]`, and `GET /api/crm/calendars`. The Skills section on `/config` has one
  card per skill with a toggle, its tools as badges, and a settings form generated from the skill's schema. The calendar field is a
  dropdown, with a text-input fallback when the list cannot load. The skeleton is in `src/components/config/skills-skeleton.tsx`.
- **README:** new scopes added to the scope table.

The work was split across five parallel Composer 2.5 subagents (calendar client, database and replay, registry and runner, booking
and contact skills, dashboard), then integrated and fixed by hand.

## Bugs and findings

1. **Migration silently skipped.** `0002` has a hand-set journal timestamp about six hours in the future. The generated `0003` had an
   earlier timestamp, so `db:migrate` reported success but skipped it. The subagent reported it as applied. Bumped `0003`'s `when` in
   `_journal.json` above `0002` and migrated. **Watch:** any migration generated in the next few hours needs the same bump.
2. **drizzle-kit generate went interactive.** It asked whether `agent_runs` was renamed from `turn_traces`, because the meta folder has
   no `0002` snapshot. The SQL was trimmed to the two intended changes.
3. **`/config` returned 500.** A client component imported `dashboard-schemas.ts`, which imports the database client, so Next tried to
   bundle `pg` (and `fs`) for the browser. Split the client-safe types and form-schema builder into `dashboard-types.ts`.
4. **Calendars kept failing after the scopes were added.** The reinstall was agency-level, so it saved a new Company token. The code
   prefers the cached Location token, which was still unexpired and carried the old scopes. Fixed in `persistOAuthExchange`: an
   agency install now clears cached Location tokens. The stale row was deleted once by hand. `/api/crm/calendars` now uses
   `HIGHLEVEL_LOCATION_ID` before the token table.
5. **shadcn CLI reintroduced the `cn` package.** `switch.tsx` imported `cn` from the unrelated npm package that Phase 1 removed. Pointed
   it at `@/lib/utils` and uninstalled the package.
6. **HighLevel API details.** The calendar endpoints use `Version: 2021-04-15`. The free-slots range is epoch milliseconds, at most
   31 days. The docs give no body for slot conflicts, so `conflict` is HTTP 409, or 400 and 422 with a slot-like message.

## Scopes

Added in the Marketplace app and reinstalled: `calendars.readonly`, `calendars/events.readonly`, `calendars/events.write`,
`locations/customFields.readonly`, and `locations.readonly` (for the location timezone).

## Verification

Done:
- `npx tsc --noEmit` passes.
- Migration `0003` is applied. `skills` exists and `messages.parts` exists.
- `GET /api/crm/calendars` returns `John Doe's Personal Calendar` (`qfSiwXaF3ANxQipuZZK1`) after the token fix.

Not done:
- Any booking through the widget: relative ask, confirm, then the appointment in the HighLevel Calendar.
- `needs_info`, `no_availability`, `slot_taken`, and `already_booked` paths.
- Tool results replayed on the next turn, and the window staying valid for Anthropic and Gemini.
- Toggling `appointment_booking` off in `/config` and confirming the agent stops offering booking.
- `next build` and ESLint.

## Known gaps and follow-ups

- **Live API checks:** whether free-slot ISO strings compare correctly between check and book, the real status code for a taken slot,
  whether `listContactAppointments` returns `calendarId`, and the custom field names for budget and preferred time.
- **Undelivered replies:** if a booking succeeds and the reply fails to send, there is no agent message row, so `parts` is lost. The
  `already_booked` check covers the double-booking risk only.
- **Reschedule and cancel** are not built. The booking result already carries the appointment ID for later.
- **Harness plan doc** still says skill outcomes are not replayed. Update Phase 6 there.
- **Git state:** nothing is committed.

## Next

- Pick the calendar in `/config`, then run the booking scenarios through the widget and check Langfuse spans for each tool call.
- Update `highlevel-agent-harness-plan.md` with the Phase 6 decisions above.
- Then Phase 5 (knowledge base and selective RAG).
