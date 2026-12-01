import { NO_TOOL_CATEGORIES } from "../dataset/schema";
import type { NoToolCaseResult } from "../types";
import { quickestTurns } from "./aggregate";
import type { NoToolProviderMetrics, NoToolRunResults } from "./types";

export const LATENCY_TARGETS_MS = { p50: 3000, p95: 6000 } as const;

const esc = (s: unknown): string =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const pct = (v: number | null): string => (v === null || Number.isNaN(v) ? "n/a" : `${(v * 100).toFixed(0)}%`);
const secs = (ms: number | null): string => (ms === null ? "n/a" : `${(ms / 1000).toFixed(2)}s`);

function rateClass(v: number | null): string {
  if (v === null) return "muted";
  if (v >= 0.9) return "good";
  if (v >= 0.7) return "warn";
  return "bad";
}

function sloClass(ms: number | null, target: number): string {
  if (ms === null) return "muted";
  return ms <= target ? "good" : "bad";
}

export function turnLatencyClass(ms: number | null): string {
  if (ms === null) return "muted";
  if (ms <= LATENCY_TARGETS_MS.p50) return "good";
  if (ms <= LATENCY_TARGETS_MS.p95) return "warn";
  return "bad";
}

const CATEGORY_LABEL: Record<string, string> = {
  greeting: "Greeting",
  thanks: "Thanks",
  ack: "Acknowledgement",
  farewell: "Farewell",
  small_talk: "Small talk",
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

function providerCard(p: NoToolProviderMetrics): string {
  const passRate = p.totals.scored > 0 ? p.totals.passed / p.totals.scored : null;
  const stat = (label: string, value: string, cls = ""): string =>
    `<div class="stat ${cls}"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
  return `<section class="card">
    <header class="card-head"><h3>${esc(p.provider)}</h3><code>${esc(p.model)}</code></header>
    <div class="headline ${rateClass(passRate)}">
      <span class="headline-num">${p.totals.passed}/${p.totals.scored}</span>
      <span class="headline-sub">cases passed (${pct(passRate)})${p.totals.infraErrors ? ` &middot; ${p.totals.infraErrors} infra excluded` : ""}</span>
    </div>
    <div class="slo-row">
      ${sloCard("Typical speed (p50)", p.latency.p50, LATENCY_TARGETS_MS.p50)}
      ${sloCard("Slow-case speed (p95)", p.latency.p95, LATENCY_TARGETS_MS.p95)}
    </div>
    <div class="stats">
      ${stat("Zero-tool rate", pct(p.noTools.passRate), rateClass(p.noTools.passRate))}
      ${stat("Non-empty reply", pct(p.reply.passRate), rateClass(p.reply.passRate))}
      ${stat("Mean latency", secs(p.latency.mean))}
      ${stat("Slowest turn", secs(p.latency.max))}
    </div>
  </section>`;
}

function quickestTurnsTable(cases: NoToolCaseResult[]): string {
  const ranked = quickestTurns(cases).slice(0, 50);
  if (ranked.length === 0) return `<p class="muted">No scored turns with latency data.</p>`;
  const rows = ranked
    .map((cr, i) => {
      const ms = cr.turn.latency.webhookToSendMs;
      const tools = cr.turn.toolCalls.map((t) => t.toolName).join(", ") || "none";
      return `<tr>
        <td class="num">${i + 1}</td>
        <td><code>${esc(cr.case.id)}</code></td>
        <td>${esc(cr.turn.provider)}</td>
        <td class="num"><span class="pill ${turnLatencyClass(ms)}">${ms === null ? "n/a" : `${Math.round(ms)} ms`}</span></td>
        <td>${esc(tools)}</td>
        <td class="num"><span class="pill ${cr.passed ? "good" : "bad"}">${cr.passed ? "pass" : "fail"}</span></td>
      </tr>`;
    })
    .join("");
  return `<table>
    <thead><tr><th class="num">#</th><th>Case</th><th>Provider</th><th class="num">Latency</th><th>Tools</th><th class="num">Pass</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="note">Sorted by webhook-to-reply latency (ascending). This is the harness <strong>floor</strong>: one generation round, no tool calls.</p>`;
}

function caseMatrix(results: NoToolRunResults): string {
  const providers = [...new Set(results.cases.map((c) => c.turn.provider))];
  const caseIds = [...new Set(results.cases.map((c) => c.case.id))].sort();
  const byKey = new Map(results.cases.map((cr) => [`${cr.case.id}\0${cr.turn.provider}`, cr]));
  const head = providers.map((p) => `<th class="num">${esc(p)}</th>`).join("");
  const rows = caseIds
    .map((id) => {
      const cells = providers
        .map((p) => {
          const cr = byKey.get(`${id}\0${p}`);
          if (!cr) return `<td class="num muted">&ndash;</td>`;
          if (cr.turn.infraError) return `<td class="num muted">infra</td>`;
          const ms = cr.turn.latency.webhookToSendMs;
          const pass = cr.passed;
          return `<td class="num"><span class="pill ${pass ? turnLatencyClass(ms) : "bad"}" title="${esc(cr.turn.toolCalls.map((t) => t.toolName).join(", ") || "no tools")}">${ms === null ? (pass ? "ok" : "fail") : `${(ms / 1000).toFixed(2)}s`}</span></td>`;
        })
        .join("");
      return `<tr><td><code>${esc(id)}</code></td>${cells}</tr>`;
    })
    .join("");
  return `<table><thead><tr><th>Case</th>${head}</tr></thead><tbody>${rows}</tbody></table>
  <p class="note">Per-case latency: <span class="lat good">&le; 3s</span> <span class="lat warn">3&ndash;6s</span> <span class="lat bad">&gt; 6s</span>. Red = quality fail (tools fired or empty reply).</p>`;
}

function categoryMatrix(providers: NoToolProviderMetrics[]): string {
  const head = providers.map((p) => `<th class="num">${esc(p.provider)}</th>`).join("");
  const rows = NO_TOOL_CATEGORIES.map((cat) => {
    const cells = providers
      .map((p) => {
        const c = p.byCategory[cat];
        if (!c || c.total === 0) return `<td class="num muted">&ndash;</td>`;
        const rate = c.passed / c.total;
        return `<td class="num"><span class="pill ${rateClass(rate)}">${c.passed}/${c.total}</span></td>`;
      })
      .join("");
    return `<tr><td>${esc(CATEGORY_LABEL[cat] ?? cat)}</td>${cells}</tr>`;
  }).join("");
  return `<table><thead><tr><th>Category</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function failuresBlock(results: NoToolRunResults): string {
  if (results.failures.length === 0) return `<p class="ok-banner">All scored turns passed.</p>`;
  const rows = results.failures
    .map(
      (f) => `<tr>
      <td><code>${esc(f.caseId)}</code></td>
      <td>${esc(f.provider)}</td>
      <td>${esc(f.score)}</td>
      <td>${esc(f.reason)}</td>
    </tr>`,
    )
    .join("");
  return `<table><thead><tr><th>Case</th><th>Provider</th><th>Score</th><th>Reason</th></tr></thead><tbody>${rows}</tbody></table>`;
}

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--ink:#1c2430;--muted:#6b7686;--line:#e4e8ee;--good:#17803d;--good-bg:#e5f5ea;--warn:#a15c00;--warn-bg:#fff2dc;--bad:#b42318;--bad-bg:#fde8e6}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:32px 20px 80px}
h1{margin:0 0 4px;font-size:28px}h2{margin:44px 0 12px;font-size:20px}h3{margin:0;font-size:18px;text-transform:capitalize}
.lead{color:var(--muted);margin:0 0 20px}
code{background:#eef1f5;padding:1px 6px;border-radius:5px;font-size:12.5px}
.note{color:var(--muted);font-size:13px;margin:10px 2px}
.muted{color:var(--muted)}
.lat.good{color:var(--good)}.lat.warn{color:var(--warn)}.lat.bad{color:var(--bad)}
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
.slo-top{display:flex;justify-content:space-between;font-size:12px}
.slo-label{font-weight:600}.slo-value{font-size:26px;font-weight:700;margin:2px 0 6px}
.bar{position:relative;height:6px;border-radius:3px;background:rgba(0,0,0,.08)}
.bar-fill{height:100%;border-radius:3px;background:currentColor}
.bar-target{position:absolute;top:-3px;width:2px;height:12px;background:var(--ink)}
.slo-target{font-size:11px;color:var(--muted);margin-top:4px}
.stats{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.stat{background:#f8f9fb;border-radius:8px;padding:8px 10px}
.stat-value{font-size:19px;font-weight:700}.stat-label{font-size:11.5px;color:var(--muted)}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;margin-bottom:12px}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{background:#f1f3f7;font-size:12.5px;color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}
.num{text-align:right;white-space:nowrap}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600;font-size:13px}
.pill.good{background:var(--good-bg)}.pill.warn{background:var(--warn-bg)}.pill.bad{background:var(--bad-bg)}.pill.muted{background:#eef1f5}
.ok-banner{background:var(--good-bg);color:var(--good);border-radius:10px;padding:12px 14px;font-weight:600}
`;

export function renderHtml(results: NoToolRunResults): string {
  const m = results.metadata;
  const when = new Date(m.timestamp).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>No-tool eval &middot; ${esc(m.runId)}</title><style>${CSS}</style></head>
<body><main>
  <h1>No-tool-call eval report</h1>
  <p class="lead">${m.dataset.caseCount} cases &times; ${m.providers.length} provider(s) &middot; harness latency floor &middot; <code>${esc(m.runId)}</code> &middot; ${esc(when)} IST</p>
  <p class="note">Every case must complete with <strong>zero tool calls</strong> and a non-empty reply. Latency SLO: p50 &le; 3s, p95 &le; 6s (webhook to reply stored).</p>

  <h2>Overview by provider</h2>
  <div class="cards">${results.providers.map(providerCard).join("")}</div>

  <h2>Quickest turns</h2>
  ${quickestTurnsTable(results.cases)}

  <h2>Per-category pass rate</h2>
  ${categoryMatrix(results.providers)}

  <h2>Per-case latency matrix</h2>
  ${caseMatrix(results)}

  <h2>Failed checks</h2>
  ${failuresBlock(results)}
</main></body></html>`;
}