import type { ProviderMetrics } from "../../core/aggregate";
import type { CaseResult } from "../../core/types";
import { CASE_CATEGORIES } from "../dataset/schema";
import type { EvalRunResults, FailureRecord } from "./types";

/** Latency targets from the assignment brief. */
export const LATENCY_TARGETS_MS = { p50: 3000, p95: 6000 } as const;

const esc = (s: unknown): string =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const pct = (v: number | null): string => (v === null || Number.isNaN(v) ? "n/a" : `${(v * 100).toFixed(0)}%`);
const dec = (v: number | null): string => (v === null || Number.isNaN(v) ? "n/a" : v.toFixed(2));
const secs = (ms: number | null): string => (ms === null ? "n/a" : `${(ms / 1000).toFixed(2)}s`);

function rateClass(v: number | null): string {
  if (v === null) return "muted";
  if (v >= 0.85) return "good";
  if (v >= 0.6) return "warn";
  return "bad";
}

/** Provider-level latency: strict pass/fail against the target. */
function sloClass(ms: number | null, target: number): string {
  if (ms === null) return "muted";
  return ms <= target ? "good" : "bad";
}

/** Single-turn latency: green within p50 target, amber within p95 target, red beyond it. */
function turnLatencyClass(ms: number | null): string {
  if (ms === null) return "muted";
  if (ms <= LATENCY_TARGETS_MS.p50) return "good";
  if (ms <= LATENCY_TARGETS_MS.p95) return "warn";
  return "bad";
}

const TAXONOMY_LABEL: Record<string, string> = {
  missed_retrieval: "Did not search the knowledge base when it should have",
  spurious_retrieval: "Searched the knowledge base when it should not have",
  vector_store_called_on_negative: "Touched the vector store on a no-search case",
  wrong_document: "Retrieved the wrong document",
  low_rank_relevant_doc: "Right document found, but ranked too low",
  below_threshold_miss: "Right document existed but scored below the threshold",
  ungrounded_claim: "Stated something the retrieved text does not support",
  failed_abstention: "Should have said it did not know, but did not",
  missing_expected_tool: "Did not use the expected tool",
  missing_required_fact: "Reply left out a required fact",
  infra_error: "Infrastructure error (not the model's fault)",
  other: "Other",
};

const CATEGORY_LABEL: Record<string, string> = {
  kb_lookup: "Knowledge-base lookup",
  chitchat: "Small talk",
  skill_only: "Skill / tool action",
  ambiguous: "Ambiguous question",
  followup: "Follow-up question",
  kb_absent: "Answer not in knowledge base",
};

function sloCard(label: string, ms: number | null, target: number): string {
  const cls = sloClass(ms, target);
  const ratio = ms === null ? 0 : Math.min(ms / (target * 2), 1) * 100;
  const targetPos = 50;
  const verdict = ms === null ? "no data" : ms <= target ? "within target" : `${((ms - target) / 1000).toFixed(2)}s over`;
  return `<div class="slo ${cls}">
    <div class="slo-top"><span class="slo-label">${label}</span><span class="slo-verdict">${esc(verdict)}</span></div>
    <div class="slo-value">${secs(ms)}</div>
    <div class="bar"><div class="bar-fill" style="width:${ratio.toFixed(1)}%"></div><div class="bar-target" style="left:${targetPos}%"></div></div>
    <div class="slo-target">target &le; ${(target / 1000).toFixed(0)}s</div>
  </div>`;
}

function providerCard(p: ProviderMetrics): string {
  const passRate = p.totals.scored > 0 ? p.totals.passed / p.totals.scored : null;
  const stat = (label: string, value: string, cls = "", hint = ""): string =>
    `<div class="stat ${cls}" ${hint ? `title="${esc(hint)}"` : ""}><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
  return `<section class="card">
    <header class="card-head">
      <h3>${esc(p.provider)}</h3>
      <code>${esc(p.model)}</code>
    </header>
    <div class="headline ${rateClass(passRate)}">
      <span class="headline-num">${p.totals.passed}/${p.totals.scored}</span>
      <span class="headline-sub">cases passed (${pct(passRate)})${p.totals.infraErrors ? ` &middot; ${p.totals.infraErrors} infra error(s) excluded` : ""}</span>
    </div>
    <div class="slo-row">
      ${sloCard("Typical speed (p50)", p.latency.p50, LATENCY_TARGETS_MS.p50)}
      ${sloCard("Slow-case speed (p95)", p.latency.p95, LATENCY_TARGETS_MS.p95)}
    </div>
    <div class="stats">
      ${stat("Searches KB when needed", pct(p.trigger.recall), rateClass(p.trigger.recall), "Trigger recall")}
      ${stat("Avoids needless searches", pct(p.trigger.precision), rateClass(p.trigger.precision), "Trigger precision")}
      ${stat("Finds the right doc", pct(p.ranking.recallAtK), rateClass(p.ranking.recallAtK), "Recall@K when retrieval ran")}
      ${stat("Right doc ranked first", dec(p.ranking.mrr), rateClass(p.ranking.mrr), "MRR when retrieval ran")}
      ${stat("Answers are grounded", pct(p.groundedness.passRate), rateClass(p.groundedness.passRate), "Judge: every claim supported by retrieved text")}
      ${stat("Admits what it does not know", pct(p.abstention.passRate), rateClass(p.abstention.passRate), "Abstention on questions the KB cannot answer")}
    </div>
  </section>`;
}

function latencyTable(providers: ProviderMetrics[]): string {
  const rows = providers
    .map(
      (p) => `<tr>
      <td><strong>${esc(p.provider)}</strong><div class="sub">${esc(p.model)}</div></td>
      <td class="num"><span class="pill ${sloClass(p.latency.p50, LATENCY_TARGETS_MS.p50)}">${secs(p.latency.p50)}</span></td>
      <td class="num"><span class="pill ${sloClass(p.latency.p95, LATENCY_TARGETS_MS.p95)}">${secs(p.latency.p95)}</span></td>
      <td class="num">${secs(p.latency.mean)}</td>
      <td class="num">${secs(p.latency.max)}</td>
      <td class="num">${p.latency.n}</td>
    </tr>`,
    )
    .join("");
  return `<table>
    <thead><tr><th>Provider</th><th class="num">p50 (target &le; 3s)</th><th class="num">p95 (target &le; 6s)</th><th class="num">Mean</th><th class="num">Slowest</th><th class="num">Turns</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="note">Latency is measured from the inbound webhook arriving to the agent's reply being stored. p50 is the middle response; p95 means 95% of replies were at least this fast. Green meets the assignment target, red misses it.</p>`;
}

function categoryMatrix(providers: ProviderMetrics[]): string {
  const head = providers.map((p) => `<th class="num">${esc(p.provider)}</th>`).join("");
  const rows = CASE_CATEGORIES.map((cat) => {
    const cells = providers
      .map((p) => {
        const c = p.byCategory[cat];
        if (!c || c.cases === 0) return `<td class="num muted">&ndash;</td>`;
        return `<td class="num"><span class="pill ${rateClass(c.passed / c.cases)}">${c.passed}/${c.cases}</span></td>`;
      })
      .join("");
    return `<tr><td>${esc(CATEGORY_LABEL[cat] ?? cat)}<div class="sub">${esc(cat)}</div></td>${cells}</tr>`;
  }).join("");
  return `<table><thead><tr><th>Type of question</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function caseKey(caseId: string, provider: string): string {
  return `${caseId}|${provider}`;
}

function caseMatrix(results: EvalRunResults): string {
  const providers = results.providers.map((p) => p.provider);
  const byKey = new Map<string, CaseResult>();
  const failuresByKey = new Map<string, FailureRecord[]>();
  for (const c of results.cases) byKey.set(caseKey(c.case.id, c.turn.provider), c);
  for (const f of results.failures) {
    const k = caseKey(f.caseId, f.provider);
    failuresByKey.set(k, [...(failuresByKey.get(k) ?? []), f]);
  }
  const caseIds = [...new Set(results.cases.map((c) => c.case.id))];

  const rows = caseIds
    .map((id) => {
      const any = results.cases.find((c) => c.case.id === id)!;
      const cells = providers
        .map((prov) => {
          const r = byKey.get(caseKey(id, prov));
          if (!r) return `<td class="muted">&ndash;</td>`;
          const ms = r.turn.latency.webhookToSendMs;
          const status = r.turn.infraError ? "infra" : r.passed ? "pass" : "fail";
          const label = r.turn.infraError ? "infra error" : r.passed ? "pass" : "fail";
          const fails = failuresByKey.get(caseKey(id, prov)) ?? [];
          const detail =
            fails.length > 0 || r.turn.responseText
              ? `<details><summary>details</summary>
                  ${fails
                    .map(
                      (f) => `<div class="fail"><div class="fail-title">${esc(TAXONOMY_LABEL[f.taxonomy] ?? f.taxonomy)}</div>
                        <div class="fail-reason">${esc(f.reason)}</div></div>`,
                    )
                    .join("")}
                  ${r.turn.responseText ? `<div class="reply"><div class="reply-label">Agent reply</div>${esc(r.turn.responseText)}</div>` : ""}
                </details>`
              : "";
          return `<td><span class="chip ${status}">${label}</span> <span class="lat ${turnLatencyClass(ms)}">${secs(ms)}</span>${detail}</td>`;
        })
        .join("");
      return `<tr><td class="case-id"><strong>${esc(id)}</strong><div class="sub">${esc(CATEGORY_LABEL[any.case.category] ?? any.case.category)}</div><div class="q">&ldquo;${esc(any.case.input)}&rdquo;</div></td>${cells}</tr>`;
    })
    .join("");

  return `<table class="cases"><thead><tr><th>Case</th>${providers.map((p) => `<th>${esc(p)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
  <p class="note">Per-case latency: <span class="lat good">&le; 3s</span> <span class="lat warn">3&ndash;6s</span> <span class="lat bad">&gt; 6s</span>. Click &ldquo;details&rdquo; to see why a case failed and what the agent actually said.</p>`;
}

function failureSummary(results: EvalRunResults): string {
  if (results.failures.length === 0) return `<p class="ok-banner">No failed checks in this run.</p>`;
  const counts = new Map<string, Map<string, number>>();
  for (const f of results.failures) {
    const byProv = counts.get(f.taxonomy) ?? new Map<string, number>();
    byProv.set(f.provider, (byProv.get(f.provider) ?? 0) + 1);
    counts.set(f.taxonomy, byProv);
  }
  const providers = results.providers.map((p) => p.provider);
  const rows = [...counts.entries()]
    .sort((a, b) => [...b[1].values()].reduce((x, y) => x + y, 0) - [...a[1].values()].reduce((x, y) => x + y, 0))
    .map(([tax, byProv]) => {
      const total = [...byProv.values()].reduce((x, y) => x + y, 0);
      return `<tr><td>${esc(TAXONOMY_LABEL[tax] ?? tax)}<div class="sub">${esc(tax)}</div></td>${providers
        .map((p) => `<td class="num">${byProv.get(p) ?? `<span class="muted">0</span>`}</td>`)
        .join("")}<td class="num"><strong>${total}</strong></td></tr>`;
    })
    .join("");

  const perCase = new Map<string, Set<string>>();
  for (const f of results.failures) perCase.set(f.caseId, (perCase.get(f.caseId) ?? new Set()).add(f.provider));
  const all = [...perCase.entries()].filter(([, s]) => s.size === providers.length).map(([id]) => id);

  return `<table><thead><tr><th>What went wrong</th>${providers.map((p) => `<th class="num">${esc(p)}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>${rows}</tbody></table>
  ${
    all.length > 0
      ? `<p class="callout"><strong>Failed on every provider:</strong> ${all.map((i) => `<code>${esc(i)}</code>`).join(", ")}. When every model fails the same case, suspect the dataset, the knowledge-base content or the retrieval settings before blaming a model.</p>`
      : ""
  }`;
}

function metadata(results: EvalRunResults): string {
  const m = results.metadata;
  const rows: [string, string][] = [
    ["Run ID", m.runId],
    ["Finished at", m.timestamp],
    ["Git", `${m.git.commit?.slice(0, 7) ?? "n/a"} on ${m.git.branch ?? "n/a"}${m.git.dirty ? " (uncommitted changes)" : ""}`],
    ["Cases", String(m.dataset.caseCount)],
    ["Providers", m.providers.map((p) => `${p.provider} (${p.model})`).join(", ")],
    ["Judge", m.judge.enabled ? (m.judge.model ?? "yes") : "off"],
    ["Retrieval", `topK ${m.retrieval.topK}, threshold ${m.retrieval.ragThreshold ?? "n/a"}, ${m.retrieval.similarity ?? "n/a"}, ${m.retrieval.embeddingModel ?? "n/a"}`],
    ["Knowledge base", `${m.retrieval.kbDocuments ?? "n/a"} documents, ${m.retrieval.kbChunks ?? "n/a"} chunks`],
    ["Temperature", String(m.retrieval.temperature ?? "n/a")],
    ["Repeats", String(m.repeats)],
    ["Dataset SHA256", m.dataset.sha256],
    ["KB SHA256", m.retrieval.kbSha256 ?? "n/a"],
    ["System prompt SHA256", m.retrieval.systemPromptSha256 ?? "n/a"],
    ["Skills instructions SHA256", m.retrieval.skillsInstructionsSha256 ?? "n/a"],
    ["Evaluator version", m.evaluatorVersion],
    ["Command flags", m.cli.argv.join(" ") || "(none)"],
  ];
  return `<table class="meta"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
  <p class="note">Two runs are only directly comparable when the dataset, knowledge base and system prompt hashes match.</p>`;
}

const GLOSSARY: [string, string][] = [
  ["Pass rate", "Share of test questions where every check passed."],
  ["Searches KB when needed (trigger recall)", "Of the questions that need company facts, how often the agent searched the knowledge base."],
  ["Avoids needless searches (trigger precision)", "Of the times the agent searched, how often a search was actually needed. 100% means it never searched for small talk or booking requests."],
  ["Finds the right doc (Recall@K)", "Whether the correct document was among the top results the search returned."],
  ["Right doc ranked first (MRR)", "1.00 means the correct document was always the first result; lower means it was buried further down."],
  ["Answers are grounded", "A judge model checks every factual claim in the reply against the retrieved text. A claim not found there counts as made up."],
  ["Admits what it does not know (abstention)", "For questions the knowledge base cannot answer, whether the agent said so (or handed over to a human) instead of inventing an answer."],
  ["p50 / p95 latency", "p50 is the typical response time. p95 is the response time that 95% of replies beat, so it shows the slow tail."],
];

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--ink:#1c2430;--muted:#6b7686;--line:#e4e8ee;--good:#17803d;--good-bg:#e5f5ea;--warn:#a15c00;--warn-bg:#fff2dc;--bad:#b42318;--bad-bg:#fde8e6;--accent:#2f5bea}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:32px 20px 80px}
h1{margin:0 0 4px;font-size:28px}h2{margin:44px 0 12px;font-size:20px}h3{margin:0;font-size:18px;text-transform:capitalize}
.lead{color:var(--muted);margin:0 0 20px}
code{background:#eef1f5;padding:1px 6px;border-radius:5px;font-size:12.5px}
.sub{color:var(--muted);font-size:12px;font-weight:400}
.note{color:var(--muted);font-size:13px;margin:10px 2px}
.muted{color:var(--muted)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
.card-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:10px}
.headline{border-radius:10px;padding:12px 14px;margin-bottom:12px;display:flex;align-items:baseline;gap:10px}
.headline-num{font-size:30px;font-weight:700}.headline-sub{font-size:13px}
.good{color:var(--good)}.warn{color:var(--warn)}.bad{color:var(--bad)}
.headline.good{background:var(--good-bg)}.headline.warn{background:var(--warn-bg)}.headline.bad{background:var(--bad-bg)}
.slo-row{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.slo{border-radius:10px;padding:10px 12px;border:1px solid var(--line)}
.slo.good{background:var(--good-bg);border-color:#bfe3cb}.slo.bad{background:var(--bad-bg);border-color:#f3c3be}
.slo-top{display:flex;justify-content:space-between;font-size:12px;color:var(--ink)}
.slo-label{font-weight:600}.slo-verdict{font-weight:600}
.slo-value{font-size:26px;font-weight:700;margin:2px 0 6px}
.bar{position:relative;height:6px;border-radius:3px;background:rgba(0,0,0,.08)}
.bar-fill{height:100%;border-radius:3px;background:currentColor}
.bar-target{position:absolute;top:-3px;width:2px;height:12px;background:var(--ink)}
.slo-target{font-size:11px;color:var(--muted);margin-top:4px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.stat{background:#f8f9fb;border-radius:8px;padding:8px 10px}
.stat-value{font-size:19px;font-weight:700}.stat-label{font-size:11.5px;color:var(--muted);line-height:1.3}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{background:#f1f3f7;font-size:12.5px;color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}
.num{text-align:right;white-space:nowrap}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600;font-size:13px}
.pill.good{background:var(--good-bg)}.pill.warn{background:var(--warn-bg)}.pill.bad{background:var(--bad-bg)}.pill.muted{background:#eef1f5}
.chip{display:inline-block;padding:1px 9px;border-radius:6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em}
.chip.pass{background:var(--good-bg);color:var(--good)}.chip.fail{background:var(--bad-bg);color:var(--bad)}.chip.infra{background:var(--warn-bg);color:var(--warn)}
.lat{font-size:12.5px;font-weight:600;padding:1px 6px;border-radius:5px}
.lat.good{background:var(--good-bg)}.lat.warn{background:var(--warn-bg)}.lat.bad{background:var(--bad-bg)}
table.cases td{min-width:150px}table.cases td.case-id{min-width:260px;max-width:340px}
.q{font-size:12.5px;color:var(--muted);margin-top:4px;font-style:italic}
details{margin-top:6px}summary{cursor:pointer;color:var(--accent);font-size:12.5px}
.fail{margin-top:8px;padding:8px 10px;background:var(--bad-bg);border-radius:8px;font-size:12.5px}
.fail-title{font-weight:700;color:var(--bad)}.fail-reason{margin-top:2px;word-break:break-word}
.reply{margin-top:8px;padding:8px 10px;background:#f3f5f9;border-radius:8px;font-size:12.5px;white-space:pre-wrap;word-break:break-word}
.reply-label{font-weight:700;color:var(--muted);font-size:11px;text-transform:uppercase;margin-bottom:2px}
.callout{background:var(--warn-bg);border-radius:10px;padding:10px 14px;font-size:13.5px}
.ok-banner{background:var(--good-bg);color:var(--good);border-radius:10px;padding:12px 14px;font-weight:600}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;margin:0 0 18px;color:var(--muted)}
table.meta th{width:210px;background:#f8f9fb}table.meta td{word-break:break-all;font-size:13px}
dl{margin:0;display:grid;grid-template-columns:260px 1fr;gap:8px 18px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 18px}
dt{font-weight:600}dd{margin:0;color:var(--muted)}
@media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}dl{grid-template-columns:1fr}.slo-row{grid-template-columns:1fr}}
`;

export function renderHtml(results: EvalRunResults): string {
  const m = results.metadata;
  const when = new Date(m.timestamp).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Retrieval eval report &middot; ${esc(m.runId)}</title><style>${CSS}</style></head>
<body><main>
  <h1>Retrieval eval report</h1>
  <p class="lead">${m.dataset.caseCount} test questions &times; ${m.providers.length} model provider(s) &middot; run <code>${esc(m.runId)}</code> &middot; ${esc(when)} IST &middot; judge: ${esc(m.judge.enabled ? m.judge.model : "off")}</p>
  <div class="legend">
    <span><strong class="good">Green</strong> meets target / healthy</span>
    <span><strong class="warn">Amber</strong> borderline</span>
    <span><strong class="bad">Red</strong> misses target / failing</span>
    <span>Latency targets: p50 &le; 3s, p95 &le; 6s</span>
  </div>

  <h2>Overview by provider</h2>
  <div class="cards">${results.providers.map(providerCard).join("")}</div>

  <h2>Latency against the assignment targets</h2>
  ${latencyTable(results.providers)}

  <h2>Results by type of question</h2>
  ${categoryMatrix(results.providers)}

  <h2>What went wrong</h2>
  ${failureSummary(results)}

  <h2>Every case, side by side</h2>
  ${caseMatrix(results)}

  <h2>What the metrics mean</h2>
  <dl>${GLOSSARY.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>

  <h2>Run details</h2>
  ${metadata(results)}
</main></body></html>
`;
}
