import type { LatencyProviderRow, LatencyRunResults, SuiteLatencySection } from "./types";

function escapeCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function fmtSec(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${(n / 1000).toFixed(2)}s`;
}

function sloLabel(p: LatencyProviderRow): string {
  const { p50Pass, p95Pass } = p.slo;
  if (p50Pass === null && p95Pass === null) return "n/a";
  const parts: string[] = [];
  if (p50Pass !== null) parts.push(`p50 ${p50Pass ? "pass" : "miss"}`);
  if (p95Pass !== null) parts.push(`p95 ${p95Pass ? "pass" : "miss"}`);
  return parts.join(", ");
}

function providerCell(section: SuiteLatencySection, provider: string): string {
  const p = section.providers.find((x) => x.provider === provider);
  if (!p) return "—";
  return `${fmtSec(p.latency.p50)} / ${fmtSec(p.latency.p95)}`;
}

function suiteTable(section: SuiteLatencySection): string[] {
  const lines = [
    `### ${section.suite} (\`${section.runId}\`)`,
    "",
    section.note,
    "",
    `Unit: **${section.unit}**.`,
    "",
    "| Provider | Model | p50 | p95 | Mean | Slowest | Samples | SLO |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const p of section.providers) {
    lines.push(
      `| ${p.provider} | ${escapeCell(p.model)} | ${fmtSec(p.latency.p50)} | ${fmtSec(p.latency.p95)} | ${fmtSec(p.latency.mean)} | ${fmtSec(p.latency.max)} | ${p.latency.n} | ${sloLabel(p)} |`,
    );
  }
  lines.push("");
  return lines;
}

export function renderMarkdown(results: LatencyRunResults): string {
  const m = results.metadata;
  const providers = [...new Set(results.suites.flatMap((s) => s.providers.map((p) => p.provider)))];

  const lines: string[] = [
    "# Cross-suite harness latency report",
    "",
    m.note,
    "",
    `Run \`${m.runId}\` · ${results.suites.length} suite(s) · ${new Date(m.timestamp).toISOString()}`,
    "",
    `Measure: ${m.measure}. Assignment targets (floor): **p50 ≤ 3s**, **p95 ≤ 6s**.`,
    "",
    "## Sources",
    "",
  ];

  for (const s of m.sources) {
    lines.push(`- **${s.suite}**: \`${s.runId}\``);
  }

  lines.push("", "## p50 / p95 by suite × provider", "");
  lines.push(`| Suite | ${providers.join(" | ")} |`);
  lines.push(`| --- | ${providers.map(() => "---").join(" | ")} |`);
  for (const section of results.suites) {
    const cells = providers.map((p) => providerCell(section, p));
    lines.push(`| ${section.suite} (${section.unit}) | ${cells.join(" | ")} |`);
  }
  lines.push("");

  lines.push("## Per suite", "");
  for (const section of results.suites) {
    lines.push(...suiteTable(section));
  }

  return lines.join("\n");
}