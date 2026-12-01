# 2026-12-01: Handover LLM-as-judge

## What changed

- Added `evals/handover/evaluators/judge-rubrics.ts`: per-criterion prompts, Zod parsing, one retry, shared helpers for KB chunks from tool calls.
- Rewrote `final-message.ts` (v2) and `summary.ts` (v2): multi-criterion judge, sub-scores, judge outage → `pass: null` (not a pass).
- Reports include judge coverage, hard/soft criterion failure counts, optional calibration flag.
- `evals/handover/judge-calibration/`: 24 labelled replies and `npm run eval:handover:judge-calibrate` (90% agreement gate, zero hard false-passes).

## How to use

1. `npm run eval:handover:judge-calibrate` with `OPENROUTER_API_KEY` set.
2. Apply `drizzle/0013_scope_and_handover_escalation.sql` if scope cases matter.
3. `npm run eval:handover` (judge on by default; `--no-judge` for cheap deterministic runs).

## Verification

- `npx tsc --noEmit -p evals/tsconfig.json`
- `npm run eval:handover:selfcheck`
- `evals/handover/report/selfcheck.ts`