# 2026-11-30 / 02 — Phase 6.1: human handover and conversation disconnect

## Goal

Add a `human_handover` skill to Phase 6. The agent should detect three cases: an explicit request for a person, customer
frustration, and out-of-scope topics. When one of them happens, it should tag the contact, assign the configured HighLevel owner,
send one closing message, and stop listening to that conversation. Later customer messages in that thread should not reach the
agent at all.

The working plan for this slice is `~/.cursor/plans/human_handover_skill_48ee7dc4.plan.md`. It builds on the skills registry from
[phase-6-skill-registry.md](phase-6-skill-registry.md).

## Design decisions

- **Hard disconnect, one way.** Once `conversations.handed_over_at` is set, the webhook returns `200 { ignored: true, reason:
  "handed_over" }` before anything is written. Customer messages after handover are not stored, and no turn runs. Staff replies
  typed in HighLevel are not ingested either, which matches the existing decision in
  [phase-3-end-to-end-flow.md](phase-3-end-to-end-flow.md). The alternatives were a passive mute (store messages but skip the
  agent) and a resume button. Both were rejected for this slice.
- **CRM actions use the existing `contacts.write` scope.** The handover tag goes through `POST /contacts/{id}/tags`, which adds
  tags without overwriting existing ones. The owner goes through `PUT /contacts/{id}` with `assignedTo`. The conversation endpoint
  does not accept `assignedTo`, so it is not used. Assigning the conversation itself would need a new scope, and this slice does not
  add one.
- **The owner is a default setting, not a per-conversation choice.** The skill setting `assignedUserId` is picked from
  `GET /api/crm/users`. If `users.readonly` is missing, the field falls back to a plain User ID input.
- **Terminal tools.** A tool can set `terminal: true`. After it runs, `prepareStep` returns `activeTools: []`, so the model writes
  its closing message with no more tool calls. This is generic. Any future skill can mark a tool as terminal.
- **Commit after send.** The tool records handover intent on the turn. `runAgentTurn` writes `handed_over_at` only after
  HighLevel accepts the closing message. If the send fails, the conversation stays open, so the customer can still reach the agent.
- **Fallback message.** If the model fails after the handover tool has run, the turn sends the skill's `fallbackFinalMessage`
  instead of going silent. The same fallback is used when the model returns empty text.
- **Defense in depth.** `runAgentTurn` checks `isConversationHandedOver` before backfill and the LLM call. A turn that was already
  queued when handover committed exits as `aborted` with `error_code = handed_over`.

## What was built

- **Schema and migration** (`src/lib/db/schema.ts`, `drizzle/0004_concerned_lester.sql`): `conversations.handed_over_at`,
  `handover_reason` (check constraint on the three reasons), and `handover_summary`. `HANDOVER_REASONS` is exported as the source
  of truth.
- **Repository** (`src/lib/db/conversations.ts`): `isConversationHandedOver`, `markConversationHandedOver`, and the three handover
  fields on `ConversationListItem`.
- **CRM client:**
  - `addContactTags` in `src/lib/crm/contacts.ts`, wrapped in `withSpan("highlevel.contacts.add_tags")`.
  - `assignedTo` added to `UpdateContactPatch`.
  - `src/lib/crm/users.ts` with `listLocationUsers` (`GET /users/?locationId=`, `Version: 2021-07-28`).
  - `GET /api/crm/users` (`src/app/api/crm/users/route.ts`), which mirrors the calendars route.
- **Skill framework:**
  - `types.ts`: `terminal` on `ToolDefinition`, `HandoverIntent`, and `onHandover` on `TurnContext`.
  - `registry.ts`: `buildPrepareStep` returns `activeTools: []` once a terminal tool has executed.
- **Tool and skill:**
  - `handover_to_human` (`src/lib/skills/tools/handover-to-human.ts`): `reason` (enum) and `summary` (max 300 characters). It
    applies the tag and owner, logs CRM failures without failing the handover, then calls `onHandover`.
  - `human_handover` (`src/lib/skills/human-handover.ts`): settings `tag` (default `human-handover`), `assignedUserId` (`ui:
    "user"`), and `fallbackFinalMessage`. The instructions describe the three trigger cases and tell the model to avoid other tools.
  - Both are registered in `src/lib/skills/index.ts`.
- **Webhook gate** (`src/app/api/webhooks/highlevel/route.ts`): checks handover after `resolveConversationId` and before
  `recordInboundMessage`.
- **Harness** (`src/lib/harness/run-turn.ts`): the pre-LLM check, the fallback reply, and `markConversationHandedOver` after
  `recordAgentReply`.
- **Control panel:**
  - `ui: "user"` in `dashboard-types.ts` and `dashboard-schemas.ts`.
  - `skill-settings-form.tsx` and `skill-card.tsx` render an owner select with an "Unassigned (keep current owner)" option, and a
    User ID input when users cannot be loaded.
  - `/developers/config/skills/page.tsx` fetches `/api/crm/users`.
- **Inbox:** `GET /api/conversations/[id]` returns the handover fields. The list shows a "Handed over" badge
  (`conversation-list.tsx`). The thread header has a badge, and a footer shows the reason, the summary, and a note that the agent no
  longer listens (`message-thread.tsx`).
- **README:** `users.readonly` added to the scope table, and `contacts.write` now mentions handover tags and owner assignment.

## Bugs and findings

1. **Migration `0004` was never applied.** `db:migrate` exited 0, but the journal entry for `0004` had a `when` timestamp
   (`1795988458868`) older than `0003` (`1796000100000`). Drizzle treats an older timestamp as already applied, so it skipped the
   file. This is the same class of bug as the Phase 6 finding about `0003`. The fix was to run the SQL by hand, record the row in
   `drizzle.__drizzle_migrations`, and bump the journal `when` to `1796000200000`. **Watch:** `db:migrate` passing does not prove a
   migration ran. Check `drizzle.__drizzle_migrations` or the column list.
2. **Inbox returned 500 until the migration was applied.** The schema selects the new columns, so every `/api/conversations` query
   failed with `column "handed_over_at" does not exist`. The webhook also failed to write, which looked like "no bot response."
   Schema-first changes need the migration to be applied before the dev server is used.
3. **TypeScript narrowed `handoverIntent` to `never`.** The callback assigns `handoverIntent` inside `resolveForTurn`, but TypeScript
   does not see that assignment, so later reads of the variable failed to type-check. `next build` caught it. The fix was a
   `handoverRef = { current: null }` object.

## Verification

Done:
- `next build` passes. The route list includes `/api/crm/users`.
- Migration `0004` is applied. `handed_over_at`, `handover_reason`, and `handover_summary` exist on `conversations`, and the
  `drizzle.__drizzle_migrations` table has four rows.
- The HighLevel tags endpoint (`POST /contacts/{id}/tags`) and the users endpoint (`GET /users/?locationId=`) were checked against
  published docs, not against the live sandbox.

Not done:
- A live handover through the widget: ask for a person, confirm the tag and owner in HighLevel, confirm the closing message, and
  confirm the inbox badge.
- A message after handover to confirm the webhook returns `ignored` and nothing is written.
- Owner dropdown with `users.readonly` granted and the app reinstalled. Until then the User ID fallback is shown.
- Out-of-scope and frustration triggers in real conversations. The instructions are untested with the model.

## Known gaps and follow-ups

- **CRM writes happen before the reply is sent.** If the closing message fails, or a double-text aborts the turn after the tool ran,
  the contact keeps the tag and owner, but the conversation is still open. The next message runs the agent again, and the tag and
  owner calls are idempotent, so this is safe but untidy.
- **Small race between send and commit.** A customer message that arrives after the closing message is sent but before
  `handed_over_at` is written can start one more turn. That turn checks handover before the LLM call, but the flag is not set yet,
  so it can reply again. The window is short. Closing it would need a conditional write, or a commit before send with rollback on
  failure.
- **Post-handover history is missing.** Because of the hard disconnect, the inbox shows the transcript up to handover and nothing
  after it, even while the human is talking to the customer in HighLevel. This is the trade-off we chose. A passive mute would
  change it.
- **No automated tests** cover the terminal-tool ordering, the webhook gate, or the fallback path. Each was checked by reading the
  code only.
- **Reversing handover** is not built. Clearing `handed_over_at` by hand re-enables the agent. A resume button is still open.

## Next

- Add `users.readonly` in the Marketplace app and reinstall. Then pick the default owner on `/developers/config/skills?skill=human_handover`.
- Run the handover scenarios through the widget, and check the Langfuse spans for `tool.handover_to_human`, and the window replay
  on the next message.
- Decide whether post-handover customer messages should be stored (passive mute), and whether a resume action is needed.
- Update [highlevel-agent-harness-plan.md](highlevel-agent-harness-plan.md) with the Phase 6.1 decisions above.
