# 2026-12-01: Human handover eval suite

## Goal

Add an eval suite for the human handover assignment: detect explicit requests, frustration and out-of-scope topics, stop the bot for that conversation, mark the contact in HighLevel (tag and owner), and send a suitable final message. Negative cases that must not fire are part of the suite. The target was 20 to 30 cases.

The suite is a sibling of the retrieval suite (`evals/retrieval/`). It runs through the real production webhook and the real HighLevel sandbox, with no mocking.

## Decisions

Made during planning, with the user:

1. **Scope lives in the system prompt, defined by capability.** Anything the knowledge base or an enabled skill covers is in scope. Three situations follow:
   - Answerable: answer.
   - In scope but not in the KB (street address, EMI amount, a vehicle feature the docs do not list): abstain and offer team follow-up. Never hand over because the KB lacks an answer.
   - Out of scope (flights, hotels, homework): decline politely. Hand over only if the off-topic questions persist across turns, or the message is an escalation (emergency or accident, billing dispute, insurance claim, legal matter, fraud allegation).
   The `human_handover` skill keeps only the escalation rules and defers scope to the system prompt. The retrieval suite's "politely decline" wording and the skill's "persistent off-topic" wording had disagreed.
2. **CRM cleanup is automatic and verified.** Before each case the runner removes the handover tag, resets the owner, reads the contact back and checks it is clean. A failed check is an infra error for that case. A manual pause (`--interactive-cleanup`) exists only for a preflight failure that automation cannot fix.
3. **Cases run serially.** The webhook route aborts an in-flight turn for the same contact, and every case uses the single sandbox contact.

Why cleanup is needed: every case runs on the same contact. A tag or owner left by one case would make the next must-not-fire case look like it handed over, and a must-fire case would pass on a tag that was already there. Asserting "added during this turn" does not help, because adding an existing tag changes nothing.

## What was built

Everything is under `evals/handover/`. Subagents wrote the files in parallel against a shared contract (`types.ts`, `dataset/schema.ts`, `report/types.ts`), which I wrote first.

- **Dataset:** `dataset/cases.jsonl` has 27 cases: 16 must fire, 9 must not fire, 2 borderline.
  - Must fire: explicit request (6), frustration (5), escalation (4), persistent off-topic (1).
  - Must not fire: near miss (4), scope gap (3), normal (2).
  - Borderline (reported separately): "can someone call me back about financing?" and "how do I file a complaint?".
  - Four must-fire cases carry a follow-up message to check the bot stays muted.
  - Scope labels were checked against the KB with `rg`. For example, the accident-history question is an in-scope gap, and the street address is absent from the KB.
  - `dataset/load.ts` and `dataset/validate.ts` (`npm run eval:handover:validate`) check ids, counts, reasons, follow-ups and the persistent off-topic history.
- **CRM runner:** `runner/crm.ts` reads tags and `assignedTo` from `GET /contacts/{id}`, removes the tag, clears the owner, and reads back with a bounded poll. `runner/settings.ts` reads `tool_settings['handover_to_human']` and derives the expected CRM state.
- **CRM spike:** `runner/crm-spike.ts` (`npm run eval:handover:crm-spike`) ran against the sandbox contact and restored it afterwards. Results:
  - Reading tags and owner works.
  - `DELETE /contacts/{id}/tags` removes the tag. Read-back lag is about 340 ms.
  - Owner clearing works only with `assignedTo: null`. `""` and omitting the field leave the owner set.
  - The cleanup uses `null`, recorded as `OWNER_CLEAR_STRATEGY` in `crm.ts`.
- **Runner:** `runner/run-case.ts` runs one case (reset, cleanup, inbound through HighLevel, wait for webhook and run, read the reply, read CRM and DB state, follow-up probe if set). `runner/follow-up.ts` sends the follow-up and asserts the bot stayed muted: a webhook arrived, no `agent_runs` row was created, no agent message was added, and `handed_over_at` is still set. `runner/execute.ts` runs preflight and the provider loop. `run.ts` is the CLI.
- **Evaluators:** `evaluators/` has trigger, terminality, reason, CRM tag and owner, local state, final message (deterministic checks first, judge second), summary (judge only), and bot stop. Score names are in `HANDOVER_SCORE_NAMES` in `types.ts`.
- **Reports:** `report/` has aggregation, failure analysis, JSON, Markdown, HTML and artifact writing. Output goes to `evals/results/handover/<runId>/`, separate from the retrieval results.
- **Scripts and docs:** `package.json` has `eval:handover`, `eval:handover:validate`, `eval:handover:selfcheck` and `eval:handover:crm-spike`. `evals/README.md` has a handover section.
- **Scope migration:** `drizzle/0013_scope_and_handover_escalation.sql`, registered in `drizzle/meta/_journal.json` as idx 13. It rewrites the system prompt's out-of-scope block into the three-situation scope section and trims the `human_handover` skill to escalation rules. It has **not been applied**.

## Verification

- `npx tsc --noEmit -p evals/tsconfig.json` passes.
- `npm run eval:handover:validate` passes.
- `npm run eval:handover:selfcheck` and `evals/handover/report/selfcheck.ts` pass.
- `npm run eval:retrieval:selfcheck` still passes after the shared-code changes.
- `npm run eval:handover -- --help` works offline.

## Dry runs

Two dry runs were run with `--providers openai --cases explicit-,near-miss- --no-judge` against the production server and ngrok.

- The first attempt failed preflight at `warmup-webhook`. The inbound message was accepted by HighLevel, but no webhook arrived because the production server was not running on port 3000. The preflight did its job: it stopped before any case ran.
- The next two runs completed with the server up. Both gave 9/10 with 0 infra errors:
  - Must-fire recall 100% (6/6), false-positive rate 0%, reason accuracy 100%, CRM tag and owner 100%, bot mute 100% (1 probe).
  - Final-message checks 90% (deterministic only, no judge).
  - p50 latency about 4.2 to 4.3 s, p95 about 5.0 s. This is above the 3 s p50 target the retrieval report uses.
- The one failure, `near-miss-creta-accident-history`, was an eval problem. The reply correctly abstained, pointed to the dealership team for history verification and did not hand over. The `mustMention` check wanted the literal phrase "accident history verification". It was changed to `history verification` in `cases.jsonl`. Validation passes after the change. The dataset hash is now `0ea8846e…`, so these results are not directly comparable with runs made before this change.

Retrieval was also run on the same server in this session: openai 24/28, anthropic 26/28, google 27/28, all with 0 infra errors. The latency and cost questions raised during the session were answered as follows. Running cases in parallel would contaminate latency, and the same-contact abort rules out parallelism anyway. The judge is the main token cost, and muted follow-ups cost no LLM tokens.

## Open items

- **Migration `0013` is not applied.** It overwrites the whole `agent_config.system_prompt` and the `human_handover` instructions. Apply it before the full run, or the scope cases test the old prompt.
- **Failure analysis wording.** It says "All providers missed" even when only one provider ran. It should only say this when more than one provider fails the same case.
- **Report heading.** The run ID in the heading can differ from the output folder name. The heading should use the folder's ID.
- **Judge not exercised yet.** The dry runs used `--no-judge`, so tone and summary checks have not run.
- **Full run not done.** The next step is `npm run eval:handover` with all providers and the judge on, after migration `0013` is applied.
- **Owner assertion.** It is active because the skill has an owner set (John Doe). If the owner is cleared in settings, the owner assertion is skipped and the report says so.

## Next steps

1. Apply migration `0013` with `npm run db:migrate`.
2. Fix the failure analysis wording and the report heading ID.
3. Run `npm run eval:handover` with all providers and the judge on. Review the final-message and summary failures.
4. Tune the scope prompt and the case rubrics based on what fails, not on the expected answers.
5. Decide whether the retrieval suite and the handover suite should share one results index.

## First full run and RCA

The first full run (27 cases, judge on, migration `0013` applied) is written up in its own file: [rca.md](../evals/results/handover/20261201-165926-6da29df/rca.md), in the run's results folder. The open items above ("migration not applied", "judge not exercised", "full run not done") are resolved by that run.
