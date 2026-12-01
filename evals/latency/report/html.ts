import { turnLatencyClass } from "../../no-tool/report/html";
import { buildLatencyResults } from "./build-from-no-tool";
import type { LatencyProviderRow, LatencyRunResults } from "./types";
import { LATENCY_TARGETS_MS } from "./types";
import type { NoToolRunResults } from "../../no-tool/report/types";

const esc = (s: unknown): string =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const secs = (ms: number | null): string => (ms === null ? "n/a" : `${(ms / 1000).toFixed(2)}s`);

function sloClass(ms: number | null, target: number): string {
  if (ms === null) return "muted";
  return ms <= target ? "good" : "bad";
}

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

function sloPill(p: LatencyProviderRow): string {
  if (p.slo.p50Pass === null && p.slo.p95Pass === null) return `<span class="pill muted">n/a</span>`;
  const ok = p.slo.p50Pass !== false && p.slo.p95Pass !== false;
  const miss = p.slo.p50Pass === false || p.slo.p95Pass === false;
  if (miss) return `<span class="pill bad">miss</span>`;
  if (ok) return `<span class="pill good">pass</span>`;
  return `<span class="pill warn">partial</span>`;
}

function providerCard(p: LatencyProviderRow): string {
  return `<section class="card">
    <header class="card-head"><h3>${esc(p.provider)}</h3><code>${esc(p.model)}</code></header>
    <div class="slo-row">
      ${sloCard("Typical speed (p50)", p.latency.p50, LATENCY_TARGETS_MS.p50)}
      ${sloCard("Slow-case speed (p95)", p.latency.p95, LATENCY_TARGETS_MS.p95)}
    </div>
    <div class="stats">
      <div class="stat"><div class="stat-value">${secs(p.latency.mean)}</div><div class="stat-label">Mean latency</div></div>
      <div class="stat"><div class="stat-value">${secs(p.latency.max)}</div><div class="stat-label">Slowest turn</div></div>
      <div class="stat"><div class="stat-value">${p.latency.n}</div><div class="stat-label">Turns measured</div></div>
      <div class="stat"><div class="stat-value">${sloPill(p)}</div><div class="stat-label">SLO (3s / 6s)</div></div>
    </div>
  </section>`;
}

function latencyTable(providers: LatencyProviderRow[]): string {
  const rows = providers
    .map(
      (p) => `<tr>
      <td><strong>${esc(p.provider)}</strong><div class="sub">${esc(p.model)}</div></td>
      <td class="num"><span class="pill ${sloClass(p.latency.p50, LATENCY_TARGETS_MS.p50)}">${secs(p.latency.p50)}</span></td>
      <td class="num"><span class="pill ${sloClass(p.latency.p95, LATENCY_TARGETS_MS.p95)}">${secs(p.latency.p95)}</span></td>
      <td class="num">${secs(p.latency.mean)}</td>
      <td class="num">${secs(p.latency.max)}</td>
      <td class="num">${p.latency.n}</td>
      <td class="num">${sloPill(p)}</td>
    </tr>`,
    )
    .join("");
  return `<table>
    <thead><tr><th>Provider</th><th class="num">p50 (target &le; 3s)</th><th class="num">p95 (target &le; 6s)</th><th class="num">Mean</th><th class="num">Slowest</th><th class="num">Turns</th><th class="num">SLO</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="note">Latency is measured from the inbound webhook arriving to the agent's reply being stored. One LLM round, zero tools.</p>`;
}

function caseMatrix(results: LatencyRunResults): string {
  const providers = [...new Set(results.turns.map((t) => t.provider))];
  const caseIds = [...new Set(results.turns.map((t) => t.caseId))].sort();
  const byKey = new Map(results.turns.map((t) => [`${t.caseId}\0${t.provider}`, t]));
  const head = providers.map((p) => `<th class="num">${esc(p)}</th>`).join("");
  const rows = caseIds
    .map((id) => {
      const cells = providers
        .map((p) => {
          const row = byKey.get(`${id}\0${p}`);
          if (!row) return `<td class="num muted">&ndash;</td>`;
          if (row.infraError) return `<td class="num muted">infra</td>`;
          const ms = row.webhookToSendMs;
          const cls = row.qualityPass ? turnLatencyClass(ms) : "bad";
          const title = row.qualityPass ? "zero-tool quality pass" : "quality fail (tools or empty reply)";
          return `<td class="num"><span class="pill ${cls}" title="${esc(title)}">${ms === null ? "n/a" : `${(ms / 1000).toFixed(2)}s`}</span></td>`;
        })
        .join("");
      return `<tr><td><code>${esc(id)}</code></td>${cells}</tr>`;
    })
    .join("");
  return `<table><thead><tr><th>Case</th>${head}</tr></thead><tbody>${rows}</tbody></table>
  <p class="note">Per-case latency: <span class="lat good">&le; 3s</span> <span class="lat warn">3&ndash;6s</span> <span class="lat bad">&gt; 6s</span>. Red cell = quality fail on that turn.</p>`;
}

function quickestTurnsTable(results: LatencyRunResults): string {
  const ranked = [...results.turns]
    .filter((t): t is typeof t & { webhookToSendMs: number } => !t.infraError && t.webhookToSendMs !== null)
    .sort((a, b) => a.webhookToSendMs - b.webhookToSendMs)
    .slice(0, 50);
  if (ranked.length === 0) return `<p class="muted">No turns with latency data.</p>`;
  const rows = ranked
    .map(
      (row, i) => `<tr>
        <td class="num">${i + 1}</td>
        <td><code>${esc(row.caseId)}</code></td>
        <td>${esc(row.provider)}</td>
        <td class="num"><span class="pill ${turnLatencyClass(row.webhookToSendMs)}">${Math.round(row.webhookToSendMs)} ms</span></td>
        <td class="num"><span class="pill ${row.qualityPass ? "good" : "bad"}">${row.qualityPass ? "pass" : "fail"}</span></td>
      </tr>`,
    )
    .join("");
  return `<table>
    <thead><tr><th class="num">#</th><th>Case</th><th>Provider</th><th class="num">Latency</th><th class="num">Quality</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="note">Sorted by webhook-to-reply latency (ascending).</p>`;
}

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--ink:#1c2430;--muted:#6b7686;--line:#e4e8ee;--good:#17803d;--good-bg:#e5f5ea;--warn:#a15c00;--warn-bg:#fff2dc;--bad:#b42318;--bad-bg:#fde8e6}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:32px 20px 80px}
h1{margin:0 0 4px;font-size:28px}h2{margin:44px 0 12px;font-size:20px}h3{margin:0;font-size:18px;text-transform:capitalize}
.lead{color:var(--muted);margin:0 0 20px}
.sub{font-size:12px;color:var(--muted);margin-top:2px}
code{background:#eef1f5;padding:1px 6px;border-radius:5px;font-size:12.5px}
.note{color:var(--muted);font-size:13px;margin:10px 2px}
.muted{color:var(--muted)}
.lat.good{color:var(--good)}.lat.warn{color:var(--warn)}.lat.bad{color:var(--bad)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
.card-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:10px}
.good{color:var(--good)}.warn{color:var(--warn)}.bad{color:var(--bad)}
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
`;

export function renderHtml(results: LatencyRunResults): string {
  const m = results.metadata;
  const when = new Date(m.timestamp).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Harness latency &middot; ${esc(m.runId)}</title><style>${CSS}</style></head>
<body><main>
  <h1>Harness latency report</h1>
  <p class="lead">${m.dataset.caseCount} cases &times; ${m.providers.length} provider(s) &middot; no-tool floor &middot; <code>${esc(m.runId)}</code> &middot; ${esc(when)} IST</p>
  <p class="note">Measure: webhook receipt to reply stored. SLO: p50 &le; 3s, p95 &le; 6s. Zero tool calls (harness minimum path).</p>

  <h2>Overview by provider</h2>
  <div class="cards">${results.providers.map(providerCard).join("")}</div>

  <h2>Latency by provider</h2>
  ${latencyTable(results.providers)}

  <h2>Per-case latency matrix</h2>
  ${caseMatrix(results)}

  <h2>Quickest turns</h2>
  ${quickestTurnsTable(results)}
</main></body></html>`;
}

export function renderHtmlFromNoTool(source: NoToolRunResults): string {
  return renderHtml(buildLatencyResults(source));
}