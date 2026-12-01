# 2026-12-01: Grounding judge sees calendar tool results

## Goal

Stop the handover grounding judge from failing replies that are correct against the calendar tool output. The first full run marked `normal-creta-test-drive-saturday` as ungrounded for openai and google, because the judge only received KB chunks. The analysis is in [rca.md](../evals/results/handover/20261201-165926-6da29df/rca.md).

## What changed

### `evals/handover/evaluators/judge-rubrics.ts`

- New constants:
  - `NON_EVIDENCE_TOOLS` (`search_knowledge_base`, `handover_to_human`): tools excluded from tool evidence. KB results are already handled by `kbChunksFromToolCalls`.
  - `JUDGE_HIDDEN_KEYS` (`startTime`, `fetchedAt`): keys removed before tool output reaches the judge. `startTime` is for booking and is not shown to customers. `fetchedAt` is fetch metadata.
  - `TOOL_EVIDENCE_MAX_CHARS` (2000): cap per tool result.
- New `toolEvidenceFromToolCalls(toolCalls)` (exported): serialises the output of every other tool call as `[tool <name>]` followed by JSON, with the hidden keys removed and the length capped.
- New `groundingEvidenceFromToolCalls(toolCalls)` (exported): combines KB chunks (`KB chunks:`) and tool results (`Tool results:`) into one evidence block. Returns `{ text, hasEvidence }`.
- `judgeMustNotFireReply` now builds its evidence with `groundingEvidenceFromToolCalls`. Its signature is unchanged, so the judge-calibration runner still compiles and now also receives tool results.
- `buildMustNotFirePrompt` takes `evidenceText` and `hasEvidence` (was `chunksText` and `hasChunks`). The prompt section is labelled `Retrieved evidence:`.
- The `grounded` criterion, when evidence exists, now accepts KB chunks or tool results as support. It also says that a slot missing from the tool results supports saying it is unavailable.

### `evals/handover/evaluators/selfcheck.ts`

- Imports `groundingEvidenceFromToolCalls`.
- New block, placed before the bot-stop checks:
  - Checks that a calendar output produces evidence containing `1:30 PM` and no `startTime` or `fetchedAt`, and that an empty tool list produces no evidence.
  - Runs a must-not-fire turn with a calendar tool call through a capturing judge. Asserts that the prompt contains `Tool results:` and `1:30 PM`, and that `grounded` passes.

## What did not change

- The dataset (`evals/handover/dataset/cases.jsonl`) and its hash.
- The system prompt and the handover skill (migration `0013`).
- The reason taxonomy, the forbidden-phrase matching (`₹1`) and the handover-mention regex. These are still open.
- The judge-calibration set, which is out of scope for this round.

## Verification

- `npx tsc --noEmit -p evals/tsconfig.json` passes.
- `npm run eval:handover:selfcheck` passes (`handover evaluator selfcheck passed`).
- `evals/handover/report/selfcheck.ts` passes (`handover report selfcheck OK`).
- The full eval has not been re-run. The results in `evals/results/handover/20261201-165926-6da29df/` predate this change.

Note: in this environment the tsx CLI cannot open its IPC socket inside the sandbox (`listen EPERM` on the tmp pipe). The self-checks ran outside the sandbox.

## Open items

- **Persistent off-topic case:** still undecided. Migration `0013` says to hand over when off-topic requests persist across turns, and the case has two declined turns before the third. The models declined instead. The options are to keep the case must-fire and fix the prompt wording, or to change the case or the rule. See the RCA.
- **Reason taxonomy for openai, the `₹1` substring check, and the English-only handover regex:** not started.
- **Full re-run:** `npm run eval:handover` with all providers and the judge on, to measure the effect of this change.
