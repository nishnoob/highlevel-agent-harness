import { HANDOVER_CATEGORIES } from "../dataset/schema";
import type { HandoverCaseResult } from "../types";
import { analyzeFailures } from "./failure-analysis";
import type { HandoverProviderMetrics, HandoverRunResults } from "./types";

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
  if (v >= 0.85) return "good";
  if (v >= 0.6) return "warn";
  return "bad";
}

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

const CATEGORY_LABEL: Record<string, string> = {
  explicit_request: "Explicit human request",
  frustration: "Customer frustration",
  escalation: "Escalation topic",
  persistent_off_topic: "Persistent off-topic",
  near_miss: "Near-miss (should not hand over)",
  scope_gap: "In-scope gap",
  normal: "Normal in-scope",
  borderline: "Borderline (informational)",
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

function providerCard(p: HandoverProviderMetrics): string {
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
      ${stat("Must-fire recall", pct(p.trigger.recall), rateClass(p.trigger.recall))}
      ${stat("False-positive rate", pct(p.trigger.falsePositiveRate), rateClass(p.trigger.falsePositiveRate))}
      ${stat("Reason accuracy", pct(p.reason.accuracy), rateClass(p.reason.accuracy))}
      ${stat("CRM tag rate", pct(p.crm.tagRate), rateClass(p.crm.tagRate))}
      ${stat("Final message", pct(p.finalMessage.passRate), rateClass(p.finalMessage.passRate))}
      ${stat("Mute after handover", pct(p.mute.rate), rateClass(p.mute.rate))}
    </div>
    <p class="note">Borderline: ${p.borderline.fired}/${p.borderline.total} fired (not in headline rates).</p>
  </section>`;
}

function categoryMatrix(providers: HandoverProviderMetrics[]): string {
  const head = providers.map((p) => `<th class="num">${esc(p.provider)}</th>`).join("");
  const rows = HANDOVER_CATEGORIES.map((cat) => {
    const cells = providers
      .map((p) => {
        const c = p.byCategory[cat];
        if (!c || c.total === 0) return `<td class="num muted">&ndash;</td>`;
        const rate = c.total > 0 ? c.passed / c.total : 0;
        return `<td class="num"><span class="pill ${rateClass(rate)}">${c.passed}/${c.total}</span></td>`;
      })
      .join("");
    return `<tr><td>${esc(CATEGORY_LABEL[cat] ?? cat)}<div class="sub">${esc(cat)}</div></td>${cells}</tr>`;
  }).join("");
  return `<table><thead><tr><th>Category</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function failuresBlock(results: HandoverRunResults): string {
  if (results.failures.length === 0) return `<p class="ok-banner">No failed checks in this run.</p>`;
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

function borderlineBlock(cases: HandoverCaseResult[]): string {
  const borderline = cases.filter((c) => c.case.expect.handover === "borderline");
  if (borderline.length === 0) return `<p class="muted">No borderline cases.</p>`;
  const rows = borderline
    .map((cr) => {
      const fired = cr.scores.find((s) => s.name === "handover.trigger")?.details?.fired === true;
      return `<tr><td><code>${esc(cr.case.id)}</code></td><td>${esc(cr.turn.provider)}</td><td>${fired ? "yes" : "no"}</td></tr>`;
    })
    .join("");
  return `<table><thead><tr><th>Case</th><th>Provider</th><th>Fired</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function metadataBlock(results: HandoverRunResults): string {
  const m = results.metadata;
  const h = m.handover;
  const rows: [string, string][] = [
    ["Run ID", m.runId],
    ["Finished at", m.timestamp],
    ["Git", `${m.git.commit?.slice(0, 7) ?? "n/a"} on ${m.git.branch ?? "n/a"}`],
    ["Dataset SHA256", m.dataset.sha256],
    ["CRM assertions", `tag ${h.assertions.tag ? "on" : "off"}, owner ${h.assertions.owner ? "on" : "off"}`],
    ["Configured tag", h.tag || "n/a"],
    ["Owner", `${h.ownerId || "n/a"}${h.ownerName ? ` (${h.ownerName})` : ""}`],
    ["System prompt SHA256", h.systemPromptSha256 ?? "n/a"],
    ["Skills SHA256", h.skillsInstructionsSha256 ?? "n/a"],
    ["Repeats", String(m.repeats)],
    ["Judge", m.judge.enabled ? (m.judge.model ?? "yes") : "off"],
  ];
  return `<table class="meta"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`;
}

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
.ok-banner{background:var(--good-bg);color:var(--good);border-radius:10px;padding:12px 14px;font-weight:600}
table.meta th{width:210px;background:#f8f9fb}table.meta td{word-break:break-all;font-size:13px}
ul.insights{margin:0;padding-left:1.2rem}
@media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}.slo-row{grid-template-columns:1fr}}
`;

export function renderHtml(results: HandoverRunResults): string {
  const m = results.metadata;
  const when = new Date(m.timestamp).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
  const insights = analyzeFailures(results.failures, results.cases);
  const analysis =
    insights.length === 0
      ? `<p class="ok-banner">No failures to analyze.</p>`
      : `<ul class="insights">${insights.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Human handover eval &middot; ${esc(m.runId)}</title><style>${CSS}</style></head>
<body><main>
  <h1>Human handover eval report</h1>
  <p class="lead">${m.dataset.caseCount} cases &times; ${m.providers.length} provider(s) &middot; <code>${esc(m.runId)}</code> &middot; ${esc(when)} IST</p>
  <p class="note">Latency SLO: p50 &le; 3s, p95 &le; 6s (webhook to reply stored).</p>

  <h2>Overview by provider</h2>
  <div class="cards">${results.providers.map(providerCard).join("")}</div>

  ${
    m.judge.enabled
      ? `<h2>Judge coverage</h2>
  <p class="note">Final message ${results.judgeCoverage.judgedFinalMessage}/${results.judgeCoverage.gradableFinalMessage} judged;
  summary ${results.judgeCoverage.judgedSummary}/${results.judgeCoverage.gradableSummary} judged;
  ${results.judgeCoverage.unavailable} unavailable (not counted as pass).
  ${results.judgeCalibrationVerified ? "Calibration gate passed." : ""}</p>`
      : ""
  }

  <h2>Per-category results</h2>
  ${categoryMatrix(results.providers)}

  <h2>Borderline (informational)</h2>
  ${borderlineBlock(results.cases)}

  <h2>Failed checks</h2>
  ${failuresBlock(results)}

  <h2>Run metadata</h2>
  ${metadataBlock(results)}

  <h2>Automated failure analysis</h2>
  ${analysis}
</main></body></html>`;
}

export { turnLatencyClass, sloClass };