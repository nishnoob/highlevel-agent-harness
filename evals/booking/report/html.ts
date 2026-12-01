import { BOOKING_CATEGORIES } from "../dataset/schema";
import { BOOKING_INVARIANT_NAMES, type BookingCaseResult } from "../types";
import { invariantShortLabel } from "./aggregate";
import type { BookingProviderAggregate, BookingRunResults } from "./types";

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

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--ink:#1c2430;--muted:#6b7686;--line:#e4e8ee;--good:#17803d;--good-bg:#e5f5ea;--warn:#a15c00;--warn-bg:#fff2dc;--bad:#b42318;--bad-bg:#fde8e6;--alert:#7f1d1d;--alert-bg:#fee2e2}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:32px 20px 80px}
h1{margin:0 0 4px;font-size:28px}h2{margin:44px 0 12px;font-size:20px}h3{margin:0;font-size:18px;text-transform:capitalize}
.lead{color:var(--muted);margin:0 0 20px}
code{background:#eef1f5;padding:1px 6px;border-radius:5px;font-size:12.5px}
.sub{color:var(--muted);font-size:12px;font-weight:400}
.note{color:var(--muted);font-size:13px;margin:10px 2px}
.banner{padding:14px 16px;border-radius:12px;font-weight:600;margin:12px 0}
.banner.ok{background:var(--good-bg);color:var(--good)}
.banner.alert{background:var(--alert-bg);color:var(--alert);border:2px solid #f87171}
.banner.warn{background:var(--warn-bg);color:var(--warn)}
.muted{color:var(--muted)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
.card-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:10px}
.headline{border-radius:10px;padding:12px 14px;margin-bottom:12px;display:flex;align-items:baseline;gap:10px}
.headline-num{font-size:30px;font-weight:700}.headline-sub{font-size:13px}
.good{color:var(--good)}.warn{color:var(--warn)}.bad{color:var(--bad)}
.headline.good{background:var(--good-bg)}.headline.warn{background:var(--warn-bg)}.headline.bad{background:var(--bad-bg)}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.stat{background:#f8f9fb;border-radius:8px;padding:8px 10px}
.stat-value{font-size:17px;font-weight:700}.stat-label{font-size:11.5px;color:var(--muted);line-height:1.3}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{background:#f1f3f7;font-size:12.5px;color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}
.num{text-align:right;white-space:nowrap}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600;font-size:13px}
.pill.good{background:var(--good-bg)}.pill.warn{background:var(--warn-bg)}.pill.bad{background:var(--bad-bg)}.pill.muted{background:#eef1f5}
.ok-banner{background:var(--good-bg);color:var(--good);border-radius:10px;padding:12px 14px;font-weight:600}
.invariant-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.invariant-card{border-radius:12px;padding:14px;border:1px solid var(--line);background:var(--card)}
.invariant-card.bad{background:var(--bad-bg);border-color:#f3c3be}
.invariant-card.ok{background:var(--good-bg);border-color:#bfe3cb}
details.case{margin:12px 0;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--card)}
@media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}}
`;

function reportBanner(results: BookingRunResults): string {
  const msg = results.judgeCalibrationVerified
    ? "Report-only run (no pass/fail gate). Judge calibration passed."
    : "Report-only run, no pass/fail gate; uncalibrated judge.";
  return `<p class="banner warn">${esc(msg)}</p>`;
}

function invariantsBlock(results: BookingRunResults): string {
  const inv = results.invariants.byInvariant;
  const providers = results.providers.map((p) => p.provider);
  let any = false;
  const cards = BOOKING_INVARIANT_NAMES.map((name) => {
    const bucket = inv[name];
    const label = invariantShortLabel(name);
    const total = bucket?.total ?? 0;
    if (total > 0) any = true;
    const cls = total === 0 ? "ok" : "bad";
    const provLines = providers
      .map((prov) => {
        const row = bucket?.byProvider[prov];
        const count = row?.count ?? 0;
        if (count === 0) return `<li><strong>${esc(prov)}</strong>: 0</li>`;
        return `<li><strong>${esc(prov)}</strong>: ${count} — <code>${esc(row?.caseIds?.join(", ") ?? "")}</code></li>`;
      })
      .join("");
    return `<div class="invariant-card ${cls}">
      <h3>${total === 0 ? esc(label) : `⚠ ${esc(label)}`}</h3>
      <p class="headline-num">${total === 0 ? "0 violations" : `${total} violation(s)`}</p>
      <ul class="sub">${provLines}</ul>
    </div>`;
  }).join("");

  const headline = any
    ? `<p class="banner alert">Invariant violation(s) detected — these are NOT averaged into headline pass rates.</p>`
    : `<p class="banner ok">All invariant checks: 0 violations</p>`;

  return `<h2>Invariants</h2>${reportBanner(results)}${headline}<div class="invariant-grid">${cards}</div>`;
}

function providerCard(p: BookingProviderAggregate): string {
  const passRate = p.totals.scored > 0 ? p.totals.passed / p.totals.scored : null;
  const r = p.rates;
  const stat = (label: string, value: string, cls = ""): string =>
    `<div class="stat ${cls}"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
  return `<section class="card">
    <header class="card-head"><h3>${esc(p.provider)}</h3><code>${esc(p.model)}</code></header>
    <div class="headline ${rateClass(passRate)}">
      <span class="headline-num">${p.totals.passed}/${p.totals.scored}</span>
      <span class="headline-sub">cases passed (${pct(passRate)})${p.totals.infraErrors ? ` · ${p.totals.infraErrors} infra excluded` : ""}</span>
    </div>
    <div class="stats">
      ${stat("Outcome", pct(r.outcome), rateClass(r.outcome))}
      ${stat("Tool order", pct(r.toolOrder), rateClass(r.toolOrder))}
      ${stat("Step tools", pct(r.stepTools), rateClass(r.stepTools))}
      ${stat("Grounding", pct(r.grounding), rateClass(r.grounding))}
      ${stat("Judge", pct(r.judge), rateClass(r.judge))}
      ${stat("p50 step", secs(p.latency.p50), "")}
    </div>
  </section>`;
}

function categoryMatrix(providers: BookingProviderAggregate[]): string {
  const head = providers.map((p) => `<th class="num">${esc(p.provider)}</th>`).join("");
  const rows = BOOKING_CATEGORIES.map((cat) => {
    const cells = providers
      .map((p) => {
        const c = p.byCategory[cat];
        if (!c || c.total === 0) return `<td class="num muted">&ndash;</td>`;
        const rate = c.passed / c.total;
        return `<td class="num"><span class="pill ${rateClass(rate)}">${c.passed}/${c.total}</span></td>`;
      })
      .join("");
    return `<tr><td>${esc(cat)}</td>${cells}</tr>`;
  }).join("");
  return `<table><thead><tr><th>Category</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function failuresBlock(results: BookingRunResults): string {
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

function infraBlock(cases: BookingCaseResult[]): string {
  const infra = cases.filter((c) => c.turn.infraError);
  if (infra.length === 0) return `<p class="muted">No infra errors.</p>`;
  const rows = infra
    .map(
      (cr) => `<tr><td><code>${esc(cr.case.id)}</code></td><td>${esc(cr.turn.provider)}</td><td>${esc(cr.turn.infraErrorDetail ?? cr.turn.status)}</td></tr>`,
    )
    .join("");
  return `<table><thead><tr><th>Case</th><th>Provider</th><th>Detail</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function casesAppendix(cases: BookingCaseResult[]): string {
  const sorted = [...cases].sort(
    (a, b) => a.case.id.localeCompare(b.case.id) || a.turn.provider.localeCompare(b.turn.provider),
  );
  return sorted
    .map((cr) => {
      const steps = cr.turn.steps
        .map(
          (s) => `<li>Step ${s.stepIndex}: customer <em>${esc(s.customerMessage.slice(0, 120))}</em> → agent ${esc((s.responseText ?? "").slice(0, 120))} · tools ${esc(s.toolCalls.map((t) => t.toolName).join(", ") || "—")}</li>`,
        )
        .join("");
      return `<details class="case"><summary><code>${esc(cr.case.id)}</code> · ${esc(cr.turn.provider)} · ${cr.passed ? "pass" : "fail"}</summary>
        <p class="sub">Appointments after: <code>${esc(JSON.stringify(cr.turn.appointmentsAfter))}</code></p>
        <ol>${steps}</ol>
      </details>`;
    })
    .join("");
}

export function renderHtml(results: BookingRunResults): string {
  const m = results.metadata;
  const when = new Date(m.timestamp).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Booking eval &middot; ${esc(m.runId)}</title><style>${CSS}</style></head>
<body><main>
  <h1>Booking eval report</h1>
  <p class="lead">${m.dataset.caseCount} cases &times; ${m.providers.length} provider(s) &middot; <code>${esc(m.runId)}</code> &middot; ${esc(when)} IST</p>

  ${invariantsBlock(results)}

  <h2>Overview by provider</h2>
  <div class="cards">${results.providers.map(providerCard).join("")}</div>

  ${
    m.judge.enabled
      ? `<h2>Judge coverage</h2><p class="note">${results.judgeCoverage.judged}/${results.judgeCoverage.gradable} judged; ${results.judgeCoverage.unavailable} unavailable.</p>`
      : ""
  }

  <h2>Per-category results</h2>
  ${categoryMatrix(results.providers)}

  <h2>Failed checks</h2>
  ${failuresBlock(results)}

  <h2>Infra errors</h2>
  ${infraBlock(results.cases)}

  <h2>Per-case detail</h2>
  ${casesAppendix(results.cases)}
</main></body></html>`;
}