# 2026-11-29 / 03 — Phase 4: local Langfuse observability

## Goal

Build Phase 4 of the [harness plan](highlevel-agent-harness-plan.md). Each agent run becomes one Langfuse trace, with the HighLevel,
context, and LLM spans nested under it. Langfuse runs locally, so no data leaves the machine. Observability failures must never fail
a turn.

## What was built

- **Local stack:** `docker-compose.yml` has a `langfuse` profile with `langfuse-web` (host port 3100), `langfuse-worker`,
  `clickhouse`, `minio` (9090), `redis`, and `langfuse-db`. The headless `LANGFUSE_INIT_*` vars create the `convo-agent` project and
  its keys on first boot. `npm run langfuse:up` and `langfuse:down` start and stop it. `db:up` still starts only the app database.
- **Keys:** `.env.example` and `.env.local` have the `LANGFUSE_*` vars.
- **SDK bootstrap:** `src/instrumentation.ts` calls `src/instrumentation-node.ts` on the Node runtime. It starts `NodeSDK` with a
  `LangfuseSpanProcessor` (immediate export) and calls `registerTelemetry(new LangfuseVercelAiSdkIntegration())`. It does nothing when
  the keys are missing. `next.config.ts` lists the Langfuse and OTel packages as server externals.
- **Helpers (`src/lib/observability/`):**
  - `with-agent-turn-trace.ts` opens the `agent.turn` root and sets `sessionId = conversationId` plus metadata (`agent_run_id`,
    `contact_id`, `location_id`, `trigger_message_id`, `window_version`). It sets input and output, and flushes in `finally`.
  - `with-span.ts` wraps child spans.
  - `processor-ref.ts` shares the span processor through `globalThis` and isolates flush errors.
  - `links.ts` builds the Langfuse traces, session, and trace URLs.
- **Harness:** `src/lib/harness/run-turn.ts` runs the body inside `withAgentTurnTrace`. Child spans cover `highlevel.backfill`,
  `context.assemble` (window size), and `highlevel.send_message` (HTTP status). `failed` and `aborted` runs mark the trace as an error
  with `error_code`. The trace ID is saved with `setLangfuseTraceId` in the existing `agent_runs.langfuse_trace_id` column from
  migration `0002`.
- **LLM:** `src/lib/llm/runner.ts` passes `telemetry` to `streamText` with `functionId: "llm.generate"`, `recordInputs` and
  `recordOutputs` on, and `runtimeContext: { provider, model }`.
- **Inbox:**
  - An **Observability** button in the header opens the Langfuse traces list.
  - A **Langfuse session** button in the thread header opens the conversation session.
  - A **View trace** pill appears on agent replies. For runs with no reply, it appears on the triggering customer message.
  - `GET /api/conversations/[id]` returns `langfuseTraceId` for each run.

## Plan vs built

| Plan item | Status | Notes |
| --- | --- | --- |
| Local Langfuse compose profile | Done | Web on 3100. MinIO 9090 still binds to all interfaces. |
| SDK bootstrap | Done | Added `AlwaysOnSampler` and `OTEL_*_EXPORTER=none`. Neither was in the plan. |
| Observability helpers | Done | Added a `ROOT_CONTEXT` detach so each turn starts a fresh root trace. |
| Harness wiring | Done | Uses `telemetry` and `runtimeContext`, not `experimental_telemetry` and `metadata`. `tsc` accepts these names. |
| Inbox links | Done, plus one extra | Runs with no reply are also linked from the customer message. |
| Verify and update plan doc | Partial | Only the trace-level check below is done. The harness plan doc is not updated. |

## Bugs and findings

1. **Spans missing for webhook turns.** `[agent.turn] start ... span=NonRecordingSpan recording=false` appeared for webhook turns,
   while `GET /` spans recorded normally. Setting `sampler: new node.AlwaysOnSampler()` fixed it. The next webhook run produced a
   full trace. **Open:** the logs don't show the inbound headers, so the source of the unsampled `traceparent` is not confirmed.
2. **Metric export noise.** `PeriodicExportingMetricReader: metrics export failed (AggregateError)` repeated in the dev log. Setting
   `OTEL_METRICS_EXPORTER=none` and `OTEL_LOGS_EXPORTER=none` stopped it. We only ship traces.
3. **Langfuse v4 REST.** `GET /api/public/traces/{id}` returns 404 on this deployment ("events_only mode"). Use
   `GET /api/public/v2/observations?traceId=…` instead.
4. **Trace pages need a Langfuse login.** The trace and session links carry no credentials. Whether to make traces public is still
   open (see Known gaps).

## Verification

Done:
- `npx tsc --noEmit` passes after each change.
- Run `eddf700e` (message "what llm model are you based on?") completed. Postgres stores `langfuse_trace_id`
  `a739e453089e0fe424eceb16cbdc27cf`. The Langfuse observations API returns seven observations in that trace:
  - `agent.turn` (root, `AGENT`)
  - `highlevel.backfill`, `context.assemble`, `highlevel.send_message` (`SPAN`)
  - `invoke_agent openai/gpt-4.1-mini` (`AGENT`) → `step 1` (`SPAN`) → `chat openai/gpt-4.1-mini` (`GENERATION`)
- The Langfuse project, trace, and session routes return HTTP 200. That only shows the app shell loads. It does not show trace data.

Not done:
- Opening a trace or session in the browser (login gate).
- Double-text, where the superseded run should show as aborted.
- Several turns in one conversation grouping under one session.
- Langfuse stopped while a message is sent (the reply should still go out).
- Starting the app with the Langfuse vars removed.

## Known gaps and follow-ups

- **Trace visibility:** decide between private traces (sign in once) and making each `agent.turn` public. Public traces expose
  customer messages and LLM I/O to anyone with the link.
- **Unsampled-parent source:** confirm whether HighLevel or a proxy sends a `traceparent`. If it does not, the `ROOT_CONTEXT`
  detach may be unnecessary.
- **`@opentelemetry/api`** is imported directly but is not listed in `package.json`.
- **Exposure in `docker-compose.yml`:** MinIO `9090` binds to all interfaces, while the other Langfuse ports bind to `127.0.0.1`.
  `TELEMETRY_ENABLED` defaults to `true`.
- **`.env.example`** now has active `LANGFUSE_*` keys, so copying it turns tracing on.
- **PII:** `recordInputs` and `recordOutputs` send full prompts and customer messages to the local Langfuse. That is fine locally.
  Review it before any shared deployment.
- **Cleanup done:** `getRunByReplyMessageId` removed. The `diag` logger and the duplicate error logging in `withSpan` removed.
  `next.config.ts` trimmed to the packages in use.
- **Git state:** the Phase 4 changes are split between staged and unstaged. Nothing is committed.

## Next

- Check the trace and session pages in the browser, then decide on public traces.
- Run the double-text, multi-turn session, Langfuse-down, and no-env startup checks.
- Update `highlevel-agent-harness-plan.md` with the Phase 4 status and the choice to store the trace ID rather than derive it.
- Re-stage and commit Phase 4.
