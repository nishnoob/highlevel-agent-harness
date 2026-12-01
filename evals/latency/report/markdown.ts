import { compareProviders } from "../../no-tool/report/aggregate";
import type { NoToolRunResults } from "../../no-tool/report/types";
import { buildLatencyResults } from "./build-from-no-tool";
import type { LatencyRunResults } from "./types";

function escapeCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function fmtMs(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${Math.round(n)}`;
}

function fmtSec(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${(n / 1000).toFixed(2)}s`;
}

function sloLabel(p50: boolean | null, p95: boolean | null): string {
  if (p50 === null && p95 === null) return "n/a";
  const parts: string[] = [];
  if (p50 !== null) parts.push(`p50 ${p50 ? "pass" : "miss"}`);
  if (p95 !== null) parts.push(`p95 ${p95 ? "pass" : "miss"}`);
  return parts.join(", ");
}

function boldIfBest(value: string, provider: string, best: string[]): string {
  if (best.includes(provider) && value !== "n/a") return `**${value}**`;
  return value;
}

function quickestTurnsFromTurns(results: LatencyRunResults) {
  return [...results.turns]
    .filter((t): t is typeof t & { webhookToSendMs: number } => !t.infraError && t.webhookToSendMs !== null)
    .sort((a, b) => a.webhookToSendMs - b.webhookToSendMs);
}

export function renderMarkdown(results: LatencyRunResults, cmp?: ReturnType<typeof compareProviders>): string {
  const m = results.metadata;
  const comparison =
    cmp ??
    compareProviders(
      results.providers.map((p) => ({
        provider: p.provider,
        model: p.model,
        latency: p.latency,
        totals: { cases: p.latency.n, scored: p.latency.n, passed: 0, infraErrors: 0 },
        noTools: { passRate: null, n: 0 },
        reply: { passRate: null, n: 0 },
        byCategory: {
          greeting: { total: 0, passed: 0, infraErrors: 0 },
          thanks: { total: 0, passed: 0, infraErrors: 0 },
          ack: { total: 0, passed: 0, infraErrors: 0 },
          farewell: { total: 0, passed: 0, infraErrors: 0 },
          small_talk: { total: 0, passed: 0, infraErrors: 0 },
        },
      })),
    );

  const lines: string[] = [
    "# Harness latency report",
    "",
    "Single LLM generation + HighLevel send, **zero tools** (no-tool harness floor).",
    "",
    `Run \`${m.runId}\` · ${m.dataset.caseCount} cases × ${m.providers.length} provider(s) · ${new Date(m.timestamp).toISOString()}`,
    "",
    `Measure: ${m.measure}. Targets: **p50 ≤ 3s**, **p95 ≤ 6s**.`,
    "",
    "## Per provider",
    "",
    "| Provider | Model | p50 | p95 | Mean | Slowest | Turns | SLO |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const p of results.providers) {
    lines.push(
      `| ${p.provider} | ${escapeCell(p.model)} | ${boldIfBest(fmtSec(p.latency.p50), p.provider, comparison.latencyP50.bestProviders)} | ${boldIfBest(fmtSec(p.latency.p95), p.provider, comparison.latencyP95.bestProviders)} | ${fmtSec(p.latency.mean)} | ${fmtSec(p.latency.max)} | ${p.latency.n} | ${sloLabel(p.slo.p50Pass, p.slo.p95Pass)} |`,
    );
  }

  lines.push("", "## Quickest turns", "", "| Rank | Case | Provider | Latency (ms) | Quality pass |");
  lines.push("| --- | --- | --- | --- | --- |");

  quickestTurnsFromTurns(results).forEach((row, i) => {
    lines.push(
      `| ${i + 1} | ${row.caseId} | ${row.provider} | ${fmtMs(row.webhookToSendMs)} | ${row.qualityPass ? "yes" : "no"} |`,
    );
  });

  lines.push("", "## Metadata", "");
  lines.push(`- Source: \`${m.sourceSuite}\` run`);
  lines.push(`- Dataset SHA256: \`${m.dataset.sha256}\``);
  lines.push(`- Git: ${m.git.commit ?? "n/a"}`);

  return lines.join("\n");
}

export function renderMarkdownFromNoTool(source: NoToolRunResults): string {
  const latency = buildLatencyResults(source);
  const cmp = compareProviders(source.providers);
  return renderMarkdown(latency, cmp);
}