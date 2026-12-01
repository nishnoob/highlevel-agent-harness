import { CASE_CATEGORIES } from "../dataset/schema";
import type { ProviderMetrics } from "../../core/aggregate";
import { analyzeFailures } from "./failure-analysis";
import type { EvalRunResults, FailureRecord } from "./types";

function escapeCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function truncate(s: string, max = 240): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

function fmtNum(n: number | null, digits = 3): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return n.toFixed(digits);
}

function fmtPct(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${(n * 100).toFixed(1)}%`;
}

function fmtMs(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "n/a";
  return `${Math.round(n)}`;
}

function boldIfBest(
  value: string,
  provider: string,
  bestProviders: string[],
): string {
  if (bestProviders.includes(provider) && value !== "n/a") {
    return `**${value}**`;
  }
  return value;
}

function metadataTable(results: EvalRunResults): string {
  const m = results.metadata;
  const rows: [string, string][] = [
    ["Run ID", m.runId],
    ["Timestamp", m.timestamp],
    ["Git commit", m.git.commit ?? "n/a"],
    ["Git branch", m.git.branch ?? "n/a"],
    ["Working tree dirty", m.git.dirty === null ? "n/a" : m.git.dirty ? "yes" : "no"],
    ["Dataset path", m.dataset.path],
    ["Dataset SHA256", m.dataset.sha256],
    ["Case count", String(m.dataset.caseCount)],
    ["Evaluator version", m.evaluatorVersion],
    ["Judge enabled", m.judge.enabled ? "yes" : "no"],
    ["Judge model", m.judge.model ?? "n/a"],
    ["topK", String(m.retrieval.topK)],
    ["RAG threshold", m.retrieval.ragThreshold === null ? "n/a" : String(m.retrieval.ragThreshold)],
    ["Similarity", m.retrieval.similarity ?? "n/a"],
    ["Embedding model", m.retrieval.embeddingModel ?? "n/a"],
    ["Chunker version", m.retrieval.chunkerVersion ?? "n/a"],
    ["KB SHA256", m.retrieval.kbSha256 ?? "n/a"],
    ["KB documents", m.retrieval.kbDocuments === null ? "n/a" : String(m.retrieval.kbDocuments)],
    ["KB chunks", m.retrieval.kbChunks === null ? "n/a" : String(m.retrieval.kbChunks)],
    ["Skills instructions SHA256", m.retrieval.skillsInstructionsSha256 ?? "n/a"],
    ["System prompt SHA256", m.retrieval.systemPromptSha256 ?? "n/a"],
    ["Temperature", m.retrieval.temperature === null ? "n/a" : String(m.retrieval.temperature)],
    ["Repeats", String(m.repeats)],
    [
      "LLM providers",
      m.providers.map((p) => `${p.provider} (${p.model})`).join("; ") || "n/a",
    ],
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

function summaryTable(results: EvalRunResults): string {
  const cmp = results.comparison;
  const providers = results.providers;

  const headers = [
    "Provider",
    "Pass rate",
    "Trigger P",
    "Trigger R",
    "Trigger F1",
    "VS clean",
    "P@K",
    "R@K",
    "MRR",
    "e2e MRR",
    "Grounded",
    "Abstention",
    "p50 ms",
    "p95 ms",
    "Infra err",
  ];

  const lines = [`| ${headers.join(" | ")} |`, `| ${headers.map(() => "---").join(" | ")} |`];

  for (const p of providers) {
    const passRate = p.totals.scored > 0 ? p.totals.passed / p.totals.scored : null;

    const cells = [
      p.provider,
      boldIfBest(fmtPct(passRate), p.provider, cmp.passRate.bestProviders),
      boldIfBest(fmtNum(p.trigger.precision), p.provider, cmp.triggerPrecision.bestProviders),
      boldIfBest(fmtNum(p.trigger.recall), p.provider, cmp.triggerRecall.bestProviders),
      boldIfBest(fmtNum(p.trigger.f1), p.provider, cmp.triggerF1.bestProviders),
      boldIfBest(fmtPct(p.trigger.vectorStoreCleanRate), p.provider, cmp.vectorStoreCleanRate.bestProviders),
      boldIfBest(fmtNum(p.ranking.precisionAtK), p.provider, cmp.rankingPrecisionAtK.bestProviders),
      boldIfBest(fmtNum(p.ranking.recallAtK), p.provider, cmp.rankingRecallAtK.bestProviders),
      boldIfBest(fmtNum(p.ranking.mrr), p.provider, cmp.rankingMrr.bestProviders),
      boldIfBest(fmtNum(p.e2e.mrr), p.provider, cmp.e2eMrr.bestProviders),
      boldIfBest(fmtPct(p.groundedness.passRate), p.provider, cmp.groundednessPassRate.bestProviders),
      boldIfBest(fmtPct(p.abstention.passRate), p.provider, cmp.abstentionPassRate.bestProviders),
      boldIfBest(fmtMs(p.latency.p50), p.provider, cmp.latencyP50.bestProviders),
      boldIfBest(fmtMs(p.latency.p95), p.provider, cmp.latencyP95.bestProviders),
      boldIfBest(String(p.totals.infraErrors), p.provider, cmp.infraErrors.bestProviders),
    ];

    lines.push(`| ${cells.map((c) => escapeCell(c)).join(" | ")} |`);
  }

  return lines.join("\n");
}

function categoryMatrix(providers: ProviderMetrics[]): string {
  const header = ["Category", ...providers.map((p) => p.provider)];
  const lines = [`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`];

  for (const cat of CASE_CATEGORIES) {
    const cells: string[] = [cat];
    for (const p of providers) {
      const row = p.byCategory[cat];
      const rate = row.cases > 0 ? `${row.passed}/${row.cases}` : "—";
      cells.push(rate);
    }
    lines.push(`| ${cells.join(" | ")} |`);
  }

  return lines.join("\n");
}

function failureSubline(f: FailureRecord): string {
  const parts: string[] = [];
  if (f.query) parts.push(`query: ${truncate(f.query, 80)}`);
  const exp = f.expectedDocs?.length ? f.expectedDocs.join(", ") : "—";
  const ret = f.retrievedDocs?.length ? f.retrievedDocs.join(", ") : "—";
  parts.push(`expected: ${exp}`);
  parts.push(`retrieved: ${ret}`);
  return parts.join(" · ");
}

function failuresSection(failures: FailureRecord[]): string {
  const quality = failures.filter((f) => f.taxonomy !== "infra_error");
  const lines = [
    "## Failed cases",
    "",
    "| Case ID | Provider | Evaluator | Taxonomy | Reason |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const f of quality) {
    lines.push(
      `| ${escapeCell(f.caseId)} | ${escapeCell(f.provider)} | ${escapeCell(f.evaluator)} | ${escapeCell(f.taxonomy)} | ${escapeCell(truncate(f.reason))} |`,
    );
    lines.push(`| | | | | _${escapeCell(failureSubline(f))}_ |`);
  }

  if (quality.length === 0) {
    lines.push("| — | — | — | — | No quality failures |");
  }

  return lines.join("\n");
}

function infraSection(failures: FailureRecord[]): string {
  const infra = failures.filter((f) => f.taxonomy === "infra_error");
  const lines = ["## Infra errors", ""];

  if (infra.length === 0) {
    lines.push("None.");
    return lines.join("\n");
  }

  lines.push("| Case ID | Provider | Reason |", "| --- | --- | --- |");
  for (const f of infra) {
    lines.push(`| ${escapeCell(f.caseId)} | ${escapeCell(f.provider)} | ${escapeCell(truncate(f.reason))} |`);
  }
  return lines.join("\n");
}

function appendix(results: EvalRunResults): string {
  const providers = [...new Set(results.cases.map((c) => c.turn.provider))].sort();
  const byCase = new Map<string, typeof results.cases>();
  for (const cr of results.cases) {
    const id = cr.case.id;
    const list = byCase.get(id) ?? [];
    list.push(cr);
    byCase.set(id, list);
  }

  const lines = [
    "## Appendix: per-case outcomes",
    "",
    `| Case ID | ${providers.join(" | ")} | Latency (ms) |`,
    `| --- | ${providers.map(() => "---").join(" | ")} | --- |`,
  ];

  const ids = [...byCase.keys()].sort();
  for (const id of ids) {
    const rows = byCase.get(id)!;
    const passCells = providers.map((prov) => {
      const cr = rows.find((r) => r.turn.provider === prov);
      if (!cr) return "—";
      if (cr.turn.infraError) return "infra";
      return cr.passed ? "pass" : "fail";
    });
    const latencies = rows
      .map((r) => r.turn.latency.webhookToSendMs)
      .filter((x): x is number => typeof x === "number");
    const latStr =
      latencies.length === 0
        ? "n/a"
        : latencies.map((n) => String(Math.round(n))).join("; ");

    lines.push(`| ${escapeCell(id)} | ${passCells.join(" | ")} | ${escapeCell(latStr)} |`);
  }

  return lines.join("\n");
}

export function renderMarkdown(results: EvalRunResults): string {
  const sections = [
    `# Retrieval eval report`,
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
    "## Per-category pass matrix",
    "",
    categoryMatrix(results.providers),
    "",
    failuresSection(results.failures),
    "",
    infraSection(results.failures),
    "",
    analyzeFailures(results),
    "",
    appendix(results),
    "",
  ];

  return sections.join("\n");
}