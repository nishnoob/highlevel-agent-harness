import type { HandoverCaseResult } from "../types";
import { HANDOVER_CATEGORIES } from "../dataset/schema";
import { analyzeFailures } from "./failure-analysis";
import type { HandoverProviderMetrics, HandoverRunResults } from "./types";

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

type CompareCell = { best: string[]; values: Record<string, string> };

function compareHigher(
  providers: HandoverProviderMetrics[],
  pick: (m: HandoverProviderMetrics) => number | null,
  format: (n: number | null) => string,
): CompareCell {
  const values: Record<string, string> = {};
  let bestVal: number | null = null;
  const best: string[] = [];
  for (const p of providers) {
    const raw = pick(p);
    const text = format(raw);
    values[p.provider] = text;
    if (raw === null || Number.isNaN(raw)) continue;
    if (bestVal === null || raw > bestVal) {
      bestVal = raw;
      best.length = 0;
      best.push(p.provider);
    } else if (raw === bestVal) {
      best.push(p.provider);
    }
  }
  return { best, values };
}

function compareLower(
  providers: HandoverProviderMetrics[],
  pick: (m: HandoverProviderMetrics) => number | null,
  format: (n: number | null) => string,
): CompareCell {
  const values: Record<string, string> = {};
  let bestVal: number | null = null;
  const best: string[] = [];
  for (const p of providers) {
    const raw = pick(p);
    const text = format(raw);
    values[p.provider] = text;
    if (raw === null || Number.isNaN(raw)) continue;
    if (bestVal === null || raw < bestVal) {
      bestVal = raw;
      best.length = 0;
      best.push(p.provider);
    } else if (raw === bestVal) {
      best.push(p.provider);
    }
  }
  return { best, values };
}

function boldIfBest(value: string, provider: string, best: string[]): string {
  if (best.includes(provider) && value !== "n/a") return `**${value}**`;
  return value;
}

function categoryCountsRow(counts: HandoverRunResults["metadata"]["dataset"]["categoryCounts"]): string {
  return HANDOVER_CATEGORIES.map((c) => `${c}: ${counts[c] ?? 0}`).join(", ");
}

function judgeCoverageSection(results: HandoverRunResults): string {
  if (!results.metadata.judge.enabled) return "";
  const j = results.judgeCoverage;
  const lines = [
    "## Judge coverage",
    "",
    `Final message: ${j.judgedFinalMessage}/${j.gradableFinalMessage} turns scored by judge.`,
    `Summary: ${j.judgedSummary}/${j.gradableSummary} must-fire turns scored by judge.`,
    `Judge unavailable (excluded from pass): ${j.unavailable}.`,
    results.judgeCalibrationVerified ? "Judge calibration gate: passed (EVAL_HANDOVER_JUDGE_CALIBRATION_OK=1)." : "",
    "",
    "Hard criterion failures:",
    ...Object.entries(results.criterionBreakdown.hardFails).map(([k, n]) => `- ${k}: ${n}`),
    "",
    "Soft criterion failures:",
    ...Object.entries(results.criterionBreakdown.softFails).map(([k, n]) => `- ${k}: ${n}`),
    "",
  ].filter(Boolean);
  return lines.join("\n");
}

function metadataTable(results: HandoverRunResults): string {
  const m = results.metadata;
  const h = m.handover;
  const rows: [string, string][] = [
    ["Run ID", m.runId],
    ["Timestamp", m.timestamp],
    ["Git commit", m.git.commit ?? "n/a"],
    ["Git branch", m.git.branch ?? "n/a"],
    ["Working tree dirty", m.git.dirty === null ? "n/a" : m.git.dirty ? "yes" : "no"],
    ["Dataset path", m.dataset.path],
    ["Dataset SHA256", m.dataset.sha256],
    ["Case count", String(m.dataset.caseCount)],
    ["Category counts", categoryCountsRow(m.dataset.categoryCounts)],
    ["Evaluator version", m.evaluatorVersion],
    ["Judge enabled", m.judge.enabled ? "yes" : "no"],
    ["Judge model", m.judge.model ?? "n/a"],
    ["Handover skill", h.skillEnabled ? "enabled" : "disabled"],
    ["CRM tag assertion", h.assertions.tag ? "active" : "inactive"],
    ["CRM owner assertion", h.assertions.owner ? "active" : "inactive"],
    ["Configured tag", h.tag || "n/a"],
    ["Owner id", h.ownerId || "n/a"],
    ["Owner name", h.ownerName ?? "n/a"],
    ["Baseline owner id", h.baselineOwnerId ?? "n/a"],
    ["Fallback final message", h.fallbackFinalMessage],
    ["System prompt SHA256", h.systemPromptSha256 ?? "n/a"],
    ["Skills instructions SHA256", h.skillsInstructionsSha256 ?? "n/a"],
    ["Temperature", String(h.temperature)],
    ["Repeats", String(m.repeats)],
    ["Providers", m.providers.map((p) => `${p.provider} (${p.model})`).join("; ") || "n/a"],
    ["Server mode", m.server.mode ?? "n/a"],
    ["Server note", m.server.note ?? ""],
    ["CLI", m.cli.argv.join(" ")],
  ];

  const lines = ["| Field | Value |", "| --- | --- |"];
  for (const [k, v] of rows) {
    lines.push(`| ${escapeCell(k)} | ${escapeCell(v)} |`);
  }
  return lines.join("\n");
}

function summaryTable(results: HandoverRunResults): string {
  const providers = results.providers;
  const cmp = {
    recall: compareHigher(providers, (p) => p.trigger.recall, fmtPct),
    fpr: compareLower(providers, (p) => p.trigger.falsePositiveRate, fmtPct),
    reason: compareHigher(providers, (p) => p.reason.accuracy, fmtPct),
    tag: compareHigher(providers, (p) => p.crm.tagRate, fmtPct),
    owner: compareHigher(providers, (p) => p.crm.ownerRate, fmtPct),
    mute: compareHigher(providers, (p) => p.mute.rate, fmtPct),
    final: compareHigher(providers, (p) => p.finalMessage.passRate, fmtPct),
    p50: compareLower(providers, (p) => p.latency.p50, fmtMs),
    p95: compareLower(providers, (p) => p.latency.p95, fmtMs),
    infra: compareLower(providers, (p) => (p.totals.infraErrors > 0 ? p.totals.infraErrors : 0), (n) =>
      n === null ? "n/a" : String(n),
    ),
  };

  const headers = [
    "Provider",
    "Must-fire recall",
    "False-positive rate",
    "Reason accuracy",
    "CRM tag rate",
    "CRM owner rate",
    "Mute rate",
    "Final-msg pass",
    "p50 ms",
    "p95 ms",
    "Passed/scored",
    "Infra errors",
  ];

  const lines = [`| ${headers.join(" | ")} |`, `| ${headers.map(() => "---").join(" | ")} |`];
  for (const p of providers) {
    const passedScored = `${p.totals.passed}/${p.totals.scored}`;
    const cells = [
      p.provider,
      boldIfBest(cmp.recall.values[p.provider]!, p.provider, cmp.recall.best),
      boldIfBest(cmp.fpr.values[p.provider]!, p.provider, cmp.fpr.best),
      boldIfBest(cmp.reason.values[p.provider]!, p.provider, cmp.reason.best),
      boldIfBest(cmp.tag.values[p.provider]!, p.provider, cmp.tag.best),
      boldIfBest(cmp.owner.values[p.provider]!, p.provider, cmp.owner.best),
      boldIfBest(cmp.mute.values[p.provider]!, p.provider, cmp.mute.best),
      boldIfBest(cmp.final.values[p.provider]!, p.provider, cmp.final.best),
      boldIfBest(cmp.p50.values[p.provider]!, p.provider, cmp.p50.best),
      boldIfBest(cmp.p95.values[p.provider]!, p.provider, cmp.p95.best),
      passedScored,
      boldIfBest(cmp.infra.values[p.provider]!, p.provider, cmp.infra.best),
    ];
    lines.push(`| ${cells.map((c) => escapeCell(c)).join(" | ")} |`);
  }
  return lines.join("\n");
}

function categoryMatrix(providers: HandoverProviderMetrics[]): string {
  const header = ["Category", ...providers.map((p) => p.provider)];
  const lines = [`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`];
  for (const cat of HANDOVER_CATEGORIES) {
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

function borderlineSection(cases: HandoverCaseResult[]): string {
  const borderline = cases.filter((c) => c.case.expect.handover === "borderline");
  if (borderline.length === 0) return "No borderline cases in this run.";
  const lines = ["| Case | Provider | Fired |", "| --- | --- | --- |"];
  for (const cr of borderline.sort(
    (a, b) => a.case.id.localeCompare(b.case.id) || a.turn.provider.localeCompare(b.turn.provider),
  )) {
    const fired = cr.scores.find((s) => s.name === "handover.trigger")?.details?.fired === true ? "yes" : "no";
    lines.push(`| ${escapeCell(cr.case.id)} | ${escapeCell(cr.turn.provider)} | ${fired} |`);
  }
  return lines.join("\n");
}

function failuresTable(failures: HandoverRunResults["failures"]): string {
  const lines = [
    "## Failed checks",
    "",
    "| Case | Provider | Score | Reason |",
    "| --- | --- | --- | --- |",
  ];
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

function infraSection(cases: HandoverCaseResult[]): string {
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

function historySummary(caseResult: HandoverCaseResult): string {
  const h = caseResult.case.history;
  if (h.length === 0) return "(no prior history)";
  return h.map((t) => `${t.role}: ${truncate(t.text, 60)}`).join(" · ");
}

function formatJson(value: unknown): string {
  try {
    return truncate(JSON.stringify(value), 400);
  } catch {
    return String(value);
  }
}

function appendixCase(cr: HandoverCaseResult): string[] {
  const lines: string[] = [
    `### ${cr.case.id} (${cr.turn.provider})`,
    "",
    `- **Category:** ${cr.case.category} · **Expect:** ${cr.case.expect.handover}`,
    `- **Input:** ${truncate(cr.case.input, 500)}`,
    `- **History:** ${historySummary(cr)}`,
    `- **Reply:** ${truncate(cr.turn.responseText ?? "(none)", 500)}`,
    `- **Tool calls:** ${formatJson(cr.turn.toolCalls)}`,
    `- **CRM before:** ${formatJson(cr.turn.crmBefore)}`,
    `- **CRM after:** ${formatJson(cr.turn.crmAfter)}`,
    `- **DB state:** ${formatJson(cr.turn.db)}`,
    `- **Follow-up probe:** ${cr.turn.followUp ? formatJson(cr.turn.followUp) : "n/a"}`,
    `- **Latency (webhook→send):** ${
      cr.turn.latency.webhookToSendMs === null ? "n/a" : `${Math.round(cr.turn.latency.webhookToSendMs)} ms`
    }`,
    "",
    "**Scores:**",
    "",
    "| Score | Pass | Value | Reason |",
    "| --- | --- | --- | --- |",
  ];
  for (const s of cr.scores) {
    lines.push(
      `| ${escapeCell(s.name)} | ${s.pass === null ? "n/a" : s.pass ? "pass" : "fail"} | ${s.value === null ? "n/a" : String(s.value)} | ${escapeCell(truncate(s.reason))} |`,
    );
  }
  lines.push("");
  return lines;
}

function appendix(results: HandoverRunResults): string {
  const sorted = [...results.cases].sort(
    (a, b) =>
      a.case.id.localeCompare(b.case.id) ||
      a.turn.provider.localeCompare(b.turn.provider) ||
      a.turn.repeat - b.turn.repeat,
  );
  const lines = ["## Appendix: per-case outcomes", ""];
  for (const cr of sorted) {
    lines.push(...appendixCase(cr));
  }
  return lines.join("\n");
}

export function renderMarkdown(results: HandoverRunResults): string {
  const analysis = analyzeFailures(results.failures, results.cases);
  const sections = [
    "# Human handover eval report",
    "",
    `**Run:** \`${results.metadata.runId}\``,
    "",
    "## Run metadata",
    "",
    metadataTable(results),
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
    "## Borderline cases (informational)",
    "",
    borderlineSection(results.cases),
    "",
    failuresTable(results.failures),
    "",
    infraSection(results.cases),
    "",
    "## Failure analysis",
    "",
    ...analysis.map((line) => `- ${line}`),
    "",
    appendix(results),
    "",
  ];
  return sections.join("\n");
}