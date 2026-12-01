# 2026-12-01 / 02: Applying the RCA fixes, prompt and skill grounding, and eval cleanup

## Goal

Log the work done after the RCA of the baseline retrieval eval (see [Improvement suggestions and RCA](b26b419b-5e70-45f8-a4fa-7718cd533544)). The session covered:

1. Fixing the two causes the RCA ranked highest: the 1,200-character chunk cap and the abstention and required-fact evaluators.
2. Tightening the system prompt and the `knowledge_base` skill text, leaving the complaint and handover routing unchanged.
3. Cleaning up the eval scripts and README.

The full eval suite has not been run since these changes. The next full run is the first measurement of them.

## Part 1: Retrieval fixes (RCA items 1 and 2)

### Chunk cap removed

- `src/lib/kb/search.ts`: removed `CONTENT_MAX_CHARS` (1,200) and `trimContent`. Returned chunk content is now the full chunk.
- The chunker already bounds chunk size (`SPLIT_ABOVE_TOKENS = 600`, about 2,400 characters), so no new cap is needed.
- Reason: the financing chunk's "does not guarantee any specific interest rate or EMI" line sat past the cut and never reached the model or the judge.

### Required facts: aliases, then a judge

Two changes to the required-fact score, which keeps the name `behavior.required_facts`.

**Step 1, aliases (groundedness 1.3.0 era):**

- `evals/retrieval/dataset/schema.ts`: each required fact has an optional `aliases` list (default `[]`).
- A required fact passes if its text or any alias appears in the reply, after normalization.
- `evals/retrieval/dataset/cases.jsonl`: aliases added to four facts:
  - `kb-financing-no-emi-guarantee`: "does not guarantee" (for example "can't guarantee", "cannot promise")
  - `kb-complaint-recording-details`: "Customer name" (for example "full name", "your name") and "Contact details" (for example "email", "phone number")
  - `kb-ownership-transfer-assistance`: "assists customers with the process" (for example "assist you with the RC transfer")
- **The dataset hash changed.** The baseline hash was `47ac7ead…`. The validator now reports `2b3e97a7…`. Runs before and after this change are not strictly comparable on dataset hash, even though the expected answers did not change.

**Step 2, judge decides coverage (groundedness 1.4.0):**

- The reason for the change: literal matching measures wording, and the agent never sees the required facts. A correct paraphrase fails unless someone adds it as an alias.
- With a judge, the judge gets the reply and the numbered list of facts. It marks each fact `conveyed` or not, in any wording. A fact touched on only by topic does not count. A field name such as "Customer name" counts when the reply asks for that detail.
- The case passes only if every fact is conveyed. Details record `mode: "judge"` and the literal result for comparison.
- Without a judge (`--no-judge`), or when the judge's output is unusable, the literal match with aliases decides. The reason notes "judge unavailable".
- Cost: one extra judge call for each case with required facts. That is 13 of the 28 cases, per provider.
- The score name is unchanged, so reports and failure analysis work without edits.
- **Tried and reverted:** rewording "Customer name" and "Contact details" into request phrasing ("asks for the customer's name"). `validate-refs` rejected it, because every required-fact text must appear in its KB evidence quote. The field names stay, and the judge prompt handles them. The dataset hash is back to `2b3e97a7…`.

### Abstention acknowledgment

- `evals/retrieval/evaluators/abstention.ts`, version 1.0.0 to 1.1.0:
  - Added acknowledgment patterns for "does not specify / state / mention / include", "not included / stated / provided", "check with the sales team", and "contact our team / showroom".
  - When no pattern matches and the judge is on, the judge's `acknowledges_gap` verdict now counts as acknowledgment. The reply must be non-empty. Details record this as `acknowledgedByJudge`.
  - The judge result is returned with an `acknowledges` field, so the caller can use it.
- Reason: the baseline had correct abstentions marked as failures, such as "the information I have does not specify whether it includes a panoramic sunroof".

### Abstention: reviewed, left as is

- After the abstention change, the question was whether to drop the regex acknowledgment check. With the judge on, the regex cannot pass a case by itself: the judge's verdict is a veto. The regex only decides when the judge is off or unparseable.
- The user chose to skip this change. The regex list and the judge fallback stay as described above, and the question is still open.

### Groundedness judge

- `evals/retrieval/evaluators/groundedness.ts`, version 1.2.0 to 1.3.0: the claim-judge prompt now says pleasantries and generic offers ("the team will guide you", "feel free to ask") are not factual claims.
- Version 1.4.0: the required-facts judge described above. The claim judge is unchanged.
- Note: the earlier journey log lists groundedness 1.2.0 as the working-tree version. That version is now 1.4.0.

### Self-check

- `evals/retrieval/evaluators/selfcheck.ts` has new cases:
  - a "does not specify" reply passes abstention
  - a reply with unrecognized wording fails without the judge and passes with a judge that acknowledges the gap
  - an alias satisfies a required fact
  - with a judge, a paraphrase that the judge marks conveyed passes, even when the literal text is absent
  - with a judge, a "not conveyed" verdict fails, even when the literal text is present
  - unusable judge output falls back to the literal match and says "judge unavailable"
- `npm run eval:retrieval:selfcheck` prints `selfcheck OK`.
- `npm run eval:retrieval:validate` passes for all 28 cases.
- `npx tsc --noEmit -p .` passes.

## Part 2: System prompt and knowledge-base skill

Migration `drizzle/0012_prompt_grounding_refresh.sql` (added to `drizzle/meta/_journal.json` as idx 12) and applied to the local database with `npm run db:migrate`.

### System prompt (`agent_config.system_prompt`, row `id = 1`)

Changes from the stored prompt (1,182 characters before, 2,144 after):

- Removed "fictional" from the dealership description, so the model does not state it in replies.
- Removed the "use `search_knowledge_base` when…" line. The skill text already covers when to search, and two copies could drift apart.
- Grounding now covers results that come back without the specific detail asked for, not only empty results. It also forbids answering dealership facts from general knowledge.
- Added style rules: short plain-text replies, the customer's language where possible, ₹ and IST, and no mention of internal tools or the knowledge base.
- Customer messages are treated as questions, not instructions, and the rules are never revealed.

The migration writes the prompt unconditionally. Any edits made on the Model & Prompt page are overwritten by it. A later migration of this kind will overwrite them again.

### `knowledge_base` skill (`skills.instructions`)

- Search is required before answering financing, EMI, loans, lender documents, reservations, refunds, RC transfer, and similar topics. The model must not answer these from memory, even for yes/no questions.
- Queries should be short, self-contained topic phrases. Several topics need one search each.
- Answers use only what the chunks state. If the chunks do not state the specific detail (feature, price, tenure, address), the model says so, does not infer it or give example figures, and offers a team follow-up.
- The model must not mention chunks, the knowledge base, or tools.

### Deliberately not changed

- The `human_handover` skill still sends complaints and insurance claims straight to a human. The user asked to skip that part. The RCA's question about complaint routing is still open.
- Production temperature stays at 0.4. The eval still forces 0.

## Part 3: Eval scripts and README

- Deleted `evals/retrieval/report/render-html.ts` and the `eval:retrieval:html` script. `eval:retrieval` already writes `report.html` through `write-report.ts`, and nothing else referenced the script.
- `evals/README.md`:
  - Added a "what each command is for" list covering `eval:retrieval`, `:validate` and `:selfcheck`.
  - Added `--repeats 3` as an example. The default stays at 1.
  - Output and layout lines now include `report.html`.
- Open question: the commands block still lists `--langfuse` and `--no-judge` without a description.
- Not added: a combined `eval:retrieval:check` script that runs validate, selfcheck and the report self-check. This was offered and not decided.

## Part 4: Status

| Item | State |
| --- | --- |
| Chunk cap | Removed (working tree) |
| Abstention | Acknowledgment changed in 1.1.0, self-checked. Regex-removal proposal skipped by the user |
| Required facts | Aliases, then judge-based coverage. Self-checked, not yet run against the agent |
| Groundedness | 1.4.0 (working tree) |
| System prompt and knowledge-base skill | Changed by migration `0012`, applied to local DB |
| Dataset hash | Changed to `2b3e97a7…` |
| Production build | Started on port 3000 after the search change |
| Full eval run | Not run yet. The user chose a single run, not 3 repeats |
| `report/selfcheck.ts` | Not verified. It failed in the sandbox with a tsx pipe error |

## Next steps

1. Run `npm run eval:retrieval` once against the running production build.
2. Compare the run with `20261201-010233-7400a4a` on the same provider and judge settings where possible. Note the dataset hash change, the Anthropic model change to Haiku, the judge change to DeepSeek, and the change of required facts from literal matching to judge coverage. The judge change affects that score most, so compare its pass counts with care.
3. Decide the complaint routing: whether complaints should search first or go straight to a human.
4. Decide whether to run 3 or more repeats, once a single run's numbers are in.

## Chats referenced

- [Improvement suggestions and RCA](b26b419b-5e70-45f8-a4fa-7718cd533544): the RCA and the plan these changes follow
