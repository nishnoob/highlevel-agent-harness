import { BOOKING_CATEGORIES } from "../dataset/schema";
import { BOOKING_INVARIANT_NAMES, type BookingCaseResult } from "../types";
import { invariantShortLabel } from "./aggregate";
import type { BookingProviderAggregate, BookingRunResults } from "./types";

function escapeCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function truncate(s: string, max = 240): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

function fmtPct(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${(n * 100).toFixed(1)}%`;
}

function fmtMs(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${Math.round(n)}`;
}

function reportNotice(results: BookingRunResults): string {
  const calibrated = results.judgeCalibrationVerified
    ? "Judge calibration gate passed (EVAL_BOOKING_JUDGE_CALIBRATION_OK=1)."
    : "Report-only run, no pass/fail gate; uncalibrated judge.";
  return calibrated;
}

function invariantsSection(results: BookingRunResults): string {
  const inv = results.invariants.byInvariant;
  const providers = results.providers.map((p) => p.provider);
  const lines: string[] = [
    "## Invariants",
    "",
    `> ${reportNotice(results)}`,
    "",
    "Invariant violations are counted separately from headline pass rates — **one premature booking must not hide in an average**.",
    "",
  ];

  let anyViolation = false;
  for (const name of BOOKING_INVARIANT_NAMES) {
    const bucket = inv[name];
    const label = invariantShortLabel(name);
    const total = bucket?.total ?? 0;
    if (total > 0) anyViolation = true;

    if (total === 0) {
      lines.push(`### ${label}: **0 violations**`);
      lines.push("");
      continue;
    }

    lines.push(`### ⚠️ ${label}: **${total} violation(s)**`);
    lines.push("");
    for (const prov of providers) {
      const row = bucket?.byProvider[prov];
      const count = row?.count ?? 0;
      const ids = row?.caseIds?.join(", ") ?? "";
      if (count === 0) {
        lines.push(`- **${prov}**: 0`);
      } else {
        lines.push(`- **${prov}**: ${count} — \`${ids}\``);
      }
    }
    lines.push("");
  }

  if (!anyViolation) {
    lines.splice(4, 0, "", "**✅ All invariant checks: 0 violations**", "");
  }

  return lines.join("\n");
}

function summaryTable(results: BookingRunResults): string {
  const headers = [
    "Provider",
    "Passed/scored",
    "Outcome",
    "Tool order",
    "Step tools",
    "Date resolution",
    "Status seen",
    "Grounding",
    "Judge",
    "p50 ms",
    "p95 ms",
    "Infra",
  ];
  const lines = [`| ${headers.join(" | ")} |`, `| ${headers.map(() => "---").join(" | ")} |`];
  for (const p of results.providers) {
    const r = p.rates;
    const cells = [
      p.provider,
      `${p.totals.passed}/${p.totals.scored}`,
      fmtPct(r.outcome),
      fmtPct(r.toolOrder),
      fmtPct(r.stepTools),
      fmtPct(r.dateResolution),
      fmtPct(r.statusSeen),
      fmtPct(r.grounding),
      fmtPct(r.judge),
      fmtMs(p.latency.p50),
      fmtMs(p.latency.p95),
      String(p.totals.infraErrors),
    ];
    lines.push(`| ${cells.map((c) => escapeCell(c)).join(" | ")} |`);
  }
  return lines.join("\n");
}

function categoryMatrix(providers: BookingProviderAggregate[]): string {
  const header = ["Category", ...providers.map((p) => p.provider)];
  const lines = [`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`];
  for (const cat of BOOKING_CATEGORIES) {
    const cells: string[] = [cat];
    for (const p of providers) {
      const row = p.byCategory[cat];
      const text =
        !row || row.total === 0 ? "—" : `${row.passed}/${row.total}${row.infraErrors ? ` (${row.infraErrors} infra)` : ""}`;
      cells.push(text);
    }
    lines.push(`| ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
}

function judgeCoverageSection(results: BookingRunResults): string {
  if (!results.metadata.judge.enabled) return "";
  const j = results.judgeCoverage;
  return [
    "## Judge coverage",
    "",
    `Overall judge score: ${j.judged}/${j.gradable} turns with judge verdict.`,
    `Judge unavailable (excluded from pass): ${j.unavailable}.`,
    results.judgeCalibrationVerified
      ? "Judge calibration gate: passed (EVAL_BOOKING_JUDGE_CALIBRATION_OK=1)."
      : "",
    "",
    "Hard criterion failures:",
    ...Object.entries(results.criterionBreakdown.hardFails).map(([k, n]) => `- ${k}: ${n}`),
    "",
    "Soft criterion failures:",
    ...Object.entries(results.criterionBreakdown.softFails).map(([k, n]) => `- ${k}: ${n}`),
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function failuresTable(failures: BookingRunResults["failures"]): string {
  const lines = ["## Failed checks", "", "| Case | Provider | Score | Reason |", "| --- | --- | --- | --- |"];
  if (failures.length === 0) {
    lines.push("| — | — | — | No failures |");
    return lines.join("\n");
  }
  for (const f of failures) {
    lines.push(
      `| ${escapeCell(f.caseId)} | ${escapeCell(f.provider)} | ${escapeCell(f.score)} | ${escapeCell(truncate(f.reason))} |`,
    );
  }
  return lines.join("\n");
}

function infraSection(cases: BookingCaseResult[]): string {
  const infra = cases.filter((c) => c.turn.infraError);
  const lines = ["## Infra errors", ""];
  if (infra.length === 0) {
    lines.push("None.");
    return lines.join("\n");
  }
  lines.push("| Case | Provider | Detail |", "| --- | --- | --- |");
  for (const cr of infra.sort((a, b) => a.case.id.localeCompare(b.case.id))) {
    const detail = cr.turn.infraErrorDetail ?? cr.turn.errorCode ?? cr.turn.status;
    lines.push(`| ${escapeCell(cr.case.id)} | ${escapeCell(cr.turn.provider)} | ${escapeCell(truncate(detail))} |`);
  }
  return lines.join("\n");
}

function formatJson(value: unknown): string {
  try {
    return truncate(JSON.stringify(value), 500);
  } catch {
    return String(value);
  }
}

function appendixCase(cr: BookingCaseResult): string[] {
  const lines: string[] = [
    `### ${cr.case.id} (${cr.turn.provider})`,
    "",
    `- **Category:** ${cr.case.category} · **Outcome expect:** ${cr.case.expect.outcome}`,
    `- **Passed:** ${cr.passed ? "yes" : "no"}${cr.turn.infraError ? " (infra error)" : ""}`,
    `- **Pick:** ${cr.turn.pick ? `${cr.turn.pick.dayLabel} ${cr.turn.pick.time}` : "n/a"}`,
    `- **Appointments before:** ${formatJson(cr.turn.appointmentsBefore)}`,
    `- **Appointments after:** ${formatJson(cr.turn.appointmentsAfter)}`,
    "",
    "**Steps:**",
    "",
  ];

  for (const step of cr.turn.steps) {
    lines.push(
      `#### Step ${step.stepIndex}`,
      "",
      `Customer: ${truncate(step.customerMessage, 400)}`,
      "",
      `Agent: ${truncate(step.responseText ?? "(none)", 400)}`,
      "",
      `Tools: ${step.toolCalls.map((t) => t.toolName).join(", ") || "(none)"}`,
      "",
    );
    if (step.hook) {
      lines.push(`Hook: ${step.hook.hook} failed=${step.hook.failed} ${step.hook.detail ?? ""}`, "");
    }
    lines.push(
      `Trace: message=${step.messageId ?? "n/a"} run=${step.agentRunId ?? "n/a"} langfuse=${step.langfuseTraceId ?? "n/a"}`,
      `Latency: ${step.latency.turnMs ?? step.latency.webhookToSendMs ?? "n/a"} ms`,
      "",
    );
  }

  lines.push(
    "**Scores:**",
    "",
    "| Score | Pass | Value | Reason |",
    "| --- | --- | --- | --- |",
  );
  for (const s of cr.scores) {
    lines.push(
      `| ${escapeCell(s.name)} | ${s.pass === null ? "n/a" : s.pass ? "pass" : "fail"} | ${s.value === null ? "n/a" : String(s.value)} | ${escapeCell(truncate(s.reason))} |`,
    );
  }
  lines.push("");
  return lines;
}

function appendix(results: BookingRunResults): string {
  const sorted = [...results.cases].sort(
    (a, b) => a.case.id.localeCompare(b.case.id) || a.turn.provider.localeCompare(b.turn.provider),
  );
  const lines = ["## Appendix: per-case detail", ""];
  for (const cr of sorted) lines.push(...appendixCase(cr));
  return lines.join("\n");
}

function metadataTable(results: BookingRunResults): string {
  const m = results.metadata;
  const b = m.booking;
  const rows: [string, string][] = [
    ["Run ID", m.runId],
    ["Timestamp", m.timestamp],
    ["Git commit", m.git.commit ?? "n/a"],
    ["Dataset SHA256", m.dataset.sha256],
    ["Evaluator version", m.evaluatorVersion],
    ["Judge", m.judge.enabled ? (m.judge.model ?? "yes") : "off"],
    ["Main calendar", b.calendars.mainCalendarId],
    ["Empty calendar", b.calendars.emptyCalendarId],
    ["Timezone", b.timezone],
    ["Contact", `${b.contact.name} (${b.contact.id})`],
    ["Contact email", b.contact.email],
    ["Skill enabled", b.skill.enabled ? "yes" : "no"],
    ["System prompt SHA256", b.systemPromptSha256 ?? "n/a"],
    ["Temperature", String(b.temperature)],
    ["Providers", m.providers.map((p) => `${p.provider} (${p.model})`).join("; ")],
    ["Server", `${m.server.mode} — ${m.server.note}`],
  ];
  const lines = ["| Field | Value |", "| --- | --- |"];
  for (const [k, v] of rows) lines.push(`| ${escapeCell(k)} | ${escapeCell(v)} |`);
  return lines.join("\n");
}

export function renderMarkdown(results: BookingRunResults): string {
  return [
    "# Booking eval report",
    "",
    `**Run:** \`${results.metadata.runId}\``,
    "",
    invariantsSection(results),
    "",
    "## Summary",
    "",
    summaryTable(results),
    "",
    judgeCoverageSection(results),
    "## Per-category pass matrix",
    "",
    categoryMatrix(results.providers),
    "",
    failuresTable(results.failures),
    "",
    infraSection(results.cases),
    "",
    "## Run metadata",
    "",
    metadataTable(results),
    "",
    appendix(results),
    "",
  ].join("\n");
}