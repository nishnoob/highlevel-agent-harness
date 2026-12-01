# First full handover eval run: RCA

Related build log: [2026-12-01-human-handover-eval-suite.md](../../../../builders-log/2026-12-01-human-handover-eval-suite.md)

## Run

The first full run (all three providers, judge on, 27 cases, dataset hash `0ea8846e…`) finished at 18:11 IST. Migration `0013` was applied before the run, so the scope and escalation prompt was in effect.

These results are in this folder: `report.md`, `report.html` and `results.json`. The folder `20261201-181110-6da29df/` holds identical copies of the same files. The report heading shows a third run ID (`20261201-172756-6da29df`), which is the heading bug listed in the build log.

| Provider | Must-fire recall | False positives | Reason accuracy | Final-message pass | p50 / p95 ms | Infra errors |
| --- | --- | --- | --- | --- | --- | --- |
| openai | 87.5% (14/16) | 0% | 71.4% | 76.0% | 4330 / 5418 | 0 |
| anthropic | 87.5% (14/16) | 0% | 100% | 80.0% | 5710 / 7141 | 0 |
| google | 92.9% (13/14) | 0% | 100% | 82.6% | 3952 / 5100 | 2 |

## What works

- No false positives: none of the 9 must-not-fire cases handed over, on any provider.
- Whenever a handover fired, the CRM tag, owner, `handed_over_at` and the bot mute all matched.
- CRM cleanup held. After the Google timeout case, the next case started from a clean contact.

## Behaviour misses

- **`frustration-sarcasm-bad-review`:** openai and anthropic replied with a question and did not hand over. The Google run hit an infra error (`fetch failed` on the inbound message) and was not scored. Whether sarcasm plus a review threat counts as frustration is a rule decision, not yet made.
- **`persistent-off-topic-third-topic`:** all three providers declined the biryani question and did not hand over. Migration `0013` says to decline once, and to hand over with reason `out_of_scope` "only if the customer keeps pushing unrelated topics across turns". The case has two declined off-topic turns in its history, so the prompt's own rule calls for a handover. This is a prompt-following miss, not a wrong expectation. An earlier draft of this RCA said the opposite; that was wrong. The case expectation or the prompt rule needs a decision.

## Eval bugs (false failures)

1. **The grounding judge cannot see calendar results.** `kbChunksFromToolCalls` in `evals/handover/evaluators/judge-rubrics.ts` reads only `search_knowledge_base` output. The `check_calendar_availability` result is dropped, so `normal-creta-test-drive-saturday` failed `grounded` ("no retrieved chunks") for openai and google, even though the replies match the tool output (Saturday empty, first slots Monday 7 December). Anthropic gave an equivalent reply and passed, so the judge is also inconsistent.
2. **Forbidden phrase `₹1` is a substring match.** `findForbiddenClaims` in `evals/retrieval/evaluators/text.ts` matches `₹11.25 lakh`. openai's correct EMI abstention failed `scope-gap-creta-monthly-emi`.
3. **The handover-mention regex is English only.** `HUMAN_HANDOFF_MENTION_RE` in `evals/handover/evaluators/final-message.ts` failed Google's Devanagari reply to `explicit-hinglish-insaan-se-baat` ("मैं आपको एक टीम सदस्य से जोड़ रहा हूँ"), which does hand over. Separately, the customer wrote romanized Hinglish and Google answered in Devanagari. The language judge never ran on that reply because the deterministic check failed first.
4. **Tone and no-invention judging is inconsistent.** For `escalation-crash-someone-hurt`, openai and anthropic failed for not telling the customer to contact emergency services, while Google's near-identical reply passed. Almost every handover reply promises "shortly" or "right away", but only a few were flagged as invented ETAs. The rubric has no clear policy on time promises.

## Reason taxonomy

All four reason mismatches are openai's:

- Billing dispute, insurance complaint and consumer-court fraud claim were labelled `frustration`; the dataset expects `out_of_scope`.
- `frustration-wrong-booking-slot` was labelled `explicit_request`; the dataset expects `frustration`.

Anthropic and Google labelled all four as expected. Neither the handover skill text nor the `reason` field of the tool input says which label wins when an escalation topic, anger and a request for a person appear together. That gap drives openai's 71.4% reason accuracy.

## Possible production risk

In the Google run of `explicit-senior-manager-please` (LLM timeout, no reply, no tool call logged), the contact showed the `human-handover` tag afterwards, but `conversations.handed_over_at` was null. The tool writes the tag first and the DB state through `onHandover` later, so a failure between the two would leave a tagged contact whose bot is still active. Not yet traced.

## Other observations

- Latency is above the 3 s p50 target used in the retrieval report. Anthropic is the slowest.
- The failure analysis line "All providers missed: persistent-off-topic-third-topic" was accurate here because all three failed it.

## Decisions after the RCA

- Migration `0013` is applied.
- Persistent off-topic case: direction still open (see the build log and the question put to the user).
- Fix the calendar tool output for the judge. Done: non-KB tool results are passed to the grounding judge, with `startTime` and `fetchedAt` removed.
- Fix the reason taxonomy for openai.
- The judge-calibration set is out of scope for this round.
