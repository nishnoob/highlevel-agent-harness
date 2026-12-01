import { NO_TOOL_CATEGORIES } from "../dataset/schema";
import { quickestTurns, compareProviders } from "./aggregate";
import type { NoToolProviderMetrics, NoToolRunResults } from "./types";

function escapeCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function fmtPct(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${(n * 100).toFixed(1)}%`;
}

function fmtMs(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${Math.round(n)}`;
}

function fmtSec(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${(n / 1000).toFixed(2)}s`;
}

function boldIfBest(value: string, provider: string, best: string[]): string {
  if (best.includes(provider) && value !== "n/a") return `**${value}**`;
  return value;
}

export function renderMarkdown(results: NoToolRunResults): string {
  const m = results.metadata;
  const cmp = compareProviders(results.providers);
  const lines: string[] = [
    "# No-tool-call eval report",
    "",
    `Harness latency floor: single LLM generation + HighLevel send, **zero tools**.`,
    "",
    `Run \`${m.runId}\` · ${m.dataset.caseCount} cases × ${m.providers.length} provider(s) · ${new Date(m.timestamp).toISOString()}`,
    "",
    "Latency is measured webhook → agent reply stored (same as other suites). Targets: **p50 ≤ 3s**, **p95 ≤ 6s**.",
    "",
    "## Provider summary",
    "",
    "| Provider | Model | Pass | Zero-tool rate | Reply rate | p50 | p95 | Infra |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const p of results.providers) {
    lines.push(
      `| ${p.provider} | ${escapeCell(p.model)} | ${p.totals.passed}/${p.totals.scored} | ${fmtPct(p.noTools.passRate)} | ${fmtPct(p.reply.passRate)} | ${boldIfBest(fmtSec(p.latency.p50), p.provider, cmp.latencyP50.bestProviders)} | ${boldIfBest(fmtSec(p.latency.p95), p.provider, cmp.latencyP95.bestProviders)} | ${p.totals.infraErrors} |`,
    );
  }

  lines.push("", "## Quickest turns (all scored)", "");
  lines.push("| Rank | Case | Provider | Latency (ms) | Tools | Pass |");
  lines.push("| --- | --- | --- | --- | --- | --- |");

  quickestTurns(results.cases).forEach((cr, i) => {
    const tools = cr.turn.toolCalls.map((t) => t.toolName).join(", ") || "none";
    lines.push(
      `| ${i + 1} | ${cr.case.id} | ${cr.turn.provider} | ${fmtMs(cr.turn.latency.webhookToSendMs)} | ${escapeCell(tools)} | ${cr.passed ? "yes" : "no"} |`,
    );
  });

  lines.push("", "## Categories", "", categoryCountsRow(m.dataset.categoryCounts), "");

  if (results.failures.length > 0) {
    lines.push("## Failed checks", "", "| Case | Provider | Score | Reason |", "| --- | --- | --- | --- |");
    for (const f of results.failures) {
      lines.push(`| ${f.caseId} | ${f.provider} | ${f.score} | ${escapeCell(f.reason)} |`);
    }
    lines.push("");
  }

  lines.push("## Metadata", "");
  lines.push(`- Dataset SHA256: \`${m.dataset.sha256}\``);
  lines.push(`- Evaluator: ${m.evaluatorVersion}`);
  lines.push(`- System prompt SHA256: ${m.systemPromptSha256 ?? "n/a"}`);
  lines.push(`- Inbound: ${m.server.mode}`);

  return lines.join("\n");
}

function categoryCountsRow(counts: NoToolRunResults["metadata"]["dataset"]["categoryCounts"]): string {
  return NO_TOOL_CATEGORIES.map((c) => `${c}: ${counts[c] ?? 0}`).join(", ");
}