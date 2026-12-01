import type { LatencyProviderRow, LatencyRunResults, SuiteLatencySection } from "./types";
import { LATENCY_TARGETS_MS } from "./types";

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

function turnLatencyClass(ms: number | null): string {
  if (ms === null) return "muted";
  if (ms <= LATENCY_TARGETS_MS.p50) return "good";
  if (ms <= LATENCY_TARGETS_MS.p95) return "warn";
  return "bad";
}

function sloPill(p: LatencyProviderRow): string {
  if (p.slo.p50Pass === null && p.slo.p95Pass === null) return `<span class="pill muted">n/a</span>`;
  if (p.slo.p50Pass === false || p.slo.p95Pass === false) return `<span class="pill bad">miss</span>`;
  if (p.slo.p50Pass === true && p.slo.p95Pass === true) return `<span class="pill good">pass</span>`;
  return `<span class="pill warn">partial</span>`;
}

function comparisonTable(results: LatencyRunResults): string {
  const providers = [...new Set(results.suites.flatMap((s) => s.providers.map((p) => p.provider)))];
  const head = providers.map((p) => `<th class="num">${esc(p)}<div class="sub">p50 / p95</div></th>`).join("");
  const rows = results.suites
    .map((section) => {
      const cells = providers
        .map((provider) => {
          const p = section.providers.find((x) => x.provider === provider);
          if (!p) return `<td class="num muted">&ndash;</td>`;
          return `<td class="num">
            <span class="pill ${sloClass(p.latency.p50, LATENCY_TARGETS_MS.p50)}">${secs(p.latency.p50)}</span>
            <span class="sep">/</span>
            <span class="pill ${sloClass(p.latency.p95, LATENCY_TARGETS_MS.p95)}">${secs(p.latency.p95)}</span>
          </td>`;
        })
        .join("");
      return `<tr>
        <td><strong>${esc(section.suite)}</strong><div class="sub">${esc(section.unit)} · <code>${esc(section.runId)}</code></div></td>
        ${cells}
      </tr>`;
    })
    .join("");
  return `<table>
    <thead><tr><th>Suite</th>${head}</tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="note">Green meets assignment target (p50 &le; 3s / p95 &le; 6s). That SLO is the harness floor; tool-heavy and multi-step suites are expected to run slower.</p>`;
}

function suiteProviderTable(section: SuiteLatencySection): string {
  const rows = section.providers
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
    <thead><tr><th>Provider</th><th class="num">p50</th><th class="num">p95</th><th class="num">Mean</th><th class="num">Slowest</th><th class="num">Samples</th><th class="num">SLO</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function suiteCaseMatrix(section: SuiteLatencySection): string {
  if (section.suite === "booking") {
    return `<p class="note">Booking latency is per step; see provider aggregates above (samples = steps).</p>`;
  }
  const providers = [...new Set(section.turns.map((t) => t.provider))];
  const caseIds = [...new Set(section.turns.map((t) => t.caseId))].sort();
  if (caseIds.length === 0) return `<p class="muted">No turn samples.</p>`;
  const byKey = new Map(section.turns.map((t) => [`${t.caseId}\0${t.provider}`, t]));
  const head = providers.map((p) => `<th class="num">${esc(p)}</th>`).join("");
  const rows = caseIds
    .map((id) => {
      const cells = providers
        .map((p) => {
          const row = byKey.get(`${id}\0${p}`);
          if (!row) return `<td class="num muted">&ndash;</td>`;
          if (row.infraError) return `<td class="num muted">infra</td>`;
          const ms = row.webhookToSendMs;
          return `<td class="num"><span class="pill ${row.qualityPass ? turnLatencyClass(ms) : "bad"}">${ms === null ? "n/a" : `${(ms / 1000).toFixed(2)}s`}</span></td>`;
        })
        .join("");
      return `<tr><td><code>${esc(id)}</code></td>${cells}</tr>`;
    })
    .join("");
  return `<table><thead><tr><th>Case</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--ink:#1c2430;--muted:#6b7686;--line:#e4e8ee;--good:#17803d;--good-bg:#e5f5ea;--warn:#a15c00;--warn-bg:#fff2dc;--bad:#b42318;--bad-bg:#fde8e6}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:32px 20px 80px}
h1{margin:0 0 4px;font-size:28px}h2{margin:44px 0 12px;font-size:20px}h3{margin:28px 0 8px;font-size:17px;text-transform:capitalize}
.lead{color:var(--muted);margin:0 0 20px}
.sub{font-size:12px;color:var(--muted);margin-top:2px}
.sep{color:var(--muted);margin:0 4px}
code{background:#eef1f5;padding:1px 6px;border-radius:5px;font-size:12.5px}
.note{color:var(--muted);font-size:13px;margin:10px 2px}
.muted{color:var(--muted)}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;margin-bottom:12px}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{background:#f1f3f7;font-size:12.5px;color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}
.num{text-align:right;white-space:nowrap}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600;font-size:13px}
.pill.good{background:var(--good-bg)}.pill.warn{background:var(--warn-bg)}.pill.bad{background:var(--bad-bg)}.pill.muted{background:#eef1f5}
.suite-block{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:16px}
`;

export function renderHtml(results: LatencyRunResults): string {
  const m = results.metadata;
  const when = new Date(m.timestamp).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  const suiteBlocks = results.suites
    .map(
      (section) => `<section class="suite-block">
      <h3>${esc(section.suite)}</h3>
      <p class="note">${esc(section.note)} Unit: <strong>${esc(section.unit)}</strong>. Source <code>${esc(section.runId)}</code>.</p>
      ${suiteProviderTable(section)}
      <h4 style="margin:16px 0 8px;font-size:14px;color:var(--muted)">Per-case matrix</h4>
      ${suiteCaseMatrix(section)}
    </section>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Harness latency &middot; ${esc(m.runId)}</title><style>${CSS}</style></head>
<body><main>
  <h1>Cross-suite harness latency</h1>
  <p class="lead">${results.suites.length} suite(s) &middot; <code>${esc(m.runId)}</code> &middot; ${esc(when)} IST</p>
  <p class="note">${esc(m.note)}</p>

  <h2>Suite &times; provider (p50 / p95)</h2>
  ${comparisonTable(results)}

  <h2>Per suite detail</h2>
  ${suiteBlocks}
</main></body></html>`;
}