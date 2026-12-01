import { SCORE_NAMES, type CapturedTurn, type CaseResult, type ScoreResult } from "../../core/types";
import type { EvalCase } from "../dataset/schema";
import type { EvalRunResults, FailureRecord, FailureTaxonomy } from "./types";

function docIdsFromTurn(turn: CapturedTurn): string[] {
  const ids = new Set<string>();
  for (const inv of turn.retrieval.invocations) {
    for (const c of inv.chunks) ids.add(c.docId);
    for (const c of inv.candidates) ids.add(c.docId);
  }
  return [...ids];
}

function expectedDocIds(c: EvalCase): string[] {
  return c.expect.relevantDocs.map((d) => d.id);
}

function responseExcerpt(turn: CapturedTurn, max = 160): string | undefined {
  const t = turn.responseText?.replace(/\s+/g, " ").trim();
  if (!t) return undefined;
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

function firstRetrievalQuery(turn: CapturedTurn): string | undefined {
  const q = turn.retrieval.invocations[0]?.query;
  return q?.trim() || undefined;
}

function isBelowThresholdMiss(c: EvalCase, turn: CapturedTurn, score: ScoreResult): boolean {
  if (score.name !== SCORE_NAMES.triggerOutcome) return false;
  if (c.expect.retrieval !== "required") return false;
  const expected = new Set(expectedDocIds(c));
  if (expected.size === 0) return false;

  for (const inv of turn.retrieval.invocations) {
    if (inv.status !== "no_relevant_results") continue;
    for (const cand of inv.candidates) {
      if (expected.has(cand.docId)) {
        return true;
      }
    }
  }
  return score.reason.toLowerCase().includes("threshold") || score.reason.toLowerCase().includes("below-threshold");
}

export function classifyFailure(
  c: EvalCase,
  turn: CapturedTurn,
  score: ScoreResult,
): FailureTaxonomy {
  if (turn.infraError) return "infra_error";

  if (isBelowThresholdMiss(c, turn, score)) {
    return "below_threshold_miss";
  }

  if (score.name === SCORE_NAMES.triggerOutcome) {
    const outcome = score.details?.outcome;
    if (outcome === "FN") return "missed_retrieval";
    if (outcome === "FP") {
      if (c.expect.retrieval === "forbidden") return "vector_store_called_on_negative";
      return "spurious_retrieval";
    }
    if (outcome === "TP" && score.pass === false) return "wrong_document";
  }

  if (score.name === SCORE_NAMES.triggerVectorStoreClean && score.pass === false) {
    return "vector_store_called_on_negative";
  }

  if (
    (score.name === SCORE_NAMES.precisionAtK ||
      score.name === SCORE_NAMES.recallAtK ||
      score.name === SCORE_NAMES.mrr) &&
    score.pass === false
  ) {
    const expected = expectedDocIds(c);
    const retrieved = docIdsFromTurn(turn);
    const hasRelevant = expected.some((id) => retrieved.includes(id));
    if (c.expect.retrieval === "required" && turn.retrieval.invoked) {
      if (!hasRelevant) return "wrong_document";
      if (score.name === SCORE_NAMES.mrr || score.reason.toLowerCase().includes("rank")) {
        return "low_rank_relevant_doc";
      }
    }
  }

  if (score.name === SCORE_NAMES.groundedness && score.pass === false) {
    return "ungrounded_claim";
  }
  if (score.name === SCORE_NAMES.groundednessDeterministic && score.pass === false) {
    return "ungrounded_claim";
  }

  if (score.name === SCORE_NAMES.abstention && score.pass === false) {
    return "failed_abstention";
  }

  if (score.name === SCORE_NAMES.expectedTool && score.pass === false) {
    return "missing_expected_tool";
  }

  if (score.name === SCORE_NAMES.requiredFacts && score.pass === false) {
    return "missing_required_fact";
  }

  if (
    c.expect.retrieval === "required" &&
    turn.retrieval.invoked &&
    score.pass === false &&
    score.name.startsWith("ranking.")
  ) {
    const expected = expectedDocIds(c);
    const retrieved = docIdsFromTurn(turn);
    if (expected.length > 0 && !expected.some((id) => retrieved.includes(id))) {
      return "wrong_document";
    }
  }

  return "other";
}

export function buildFailures(caseResults: CaseResult[]): FailureRecord[] {
  const failures: FailureRecord[] = [];

  for (const cr of caseResults) {
    if (cr.turn.infraError) {
      failures.push({
        caseId: cr.case.id,
        provider: cr.turn.provider,
        category: cr.case.category,
        evaluator: "infra",
        reason: cr.turn.infraErrorDetail ?? cr.turn.errorCode ?? cr.turn.status,
        taxonomy: "infra_error",
        query: firstRetrievalQuery(cr.turn),
        expectedDocs: expectedDocIds(cr.case),
        retrievedDocs: docIdsFromTurn(cr.turn),
        responseExcerpt: responseExcerpt(cr.turn),
      });
      continue;
    }

    for (const score of cr.scores) {
      if (score.pass !== false) continue;

      failures.push({
        caseId: cr.case.id,
        provider: cr.turn.provider,
        category: cr.case.category,
        evaluator: score.name,
        reason: score.reason,
        taxonomy: classifyFailure(cr.case, cr.turn, score),
        query: firstRetrievalQuery(cr.turn),
        expectedDocs: expectedDocIds(cr.case),
        retrievedDocs: docIdsFromTurn(cr.turn),
        responseExcerpt: responseExcerpt(cr.turn),
      });
    }
  }

  failures.sort((a, b) => a.caseId.localeCompare(b.caseId) || a.provider.localeCompare(b.provider));
  return failures;
}

function groupBy<T>(items: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const arr = m.get(k) ?? [];
    arr.push(item);
    m.set(k, arr);
  }
  return m;
}

export function analyzeFailures(results: EvalRunResults): string {
  const lines: string[] = ["## Failure analysis", ""];
  const qualityFailures = results.failures.filter((f) => f.taxonomy !== "infra_error");

  if (qualityFailures.length === 0) {
    lines.push("No quality failures recorded.");
    return lines.join("\n");
  }

  const byTaxonomy = groupBy(qualityFailures, (f) => f.taxonomy);
  const providerSet = new Set(results.providers.map((p) => p.provider));

  for (const taxonomy of [...byTaxonomy.keys()].sort()) {
    const group = byTaxonomy.get(taxonomy)!;
    lines.push(`### ${taxonomy} (${group.length})`);

    const byProvider = groupBy(group, (f) => f.provider);
    const counts = [...providerSet]
      .map((p) => `${p}: ${(byProvider.get(p) ?? []).length}`)
      .join(", ");
    lines.push(`By provider: ${counts}`);

    const sample = group.slice(0, 5);
    for (const f of sample) {
      lines.push(`- **${f.caseId}** (${f.provider}): ${f.reason}`);
    }
    if (group.length > sample.length) {
      lines.push(`- … and ${group.length - sample.length} more`);
    }
    lines.push("");
  }

  const byCase = groupBy(qualityFailures, (f) => f.caseId);
  const allProviderFails: string[] = [];
  const singleProviderFails: { caseId: string; provider: string }[] = [];

  for (const [caseId, fails] of byCase) {
    const providersFailed = new Set(fails.map((f) => f.provider));
    if (providersFailed.size >= providerSet.size && providerSet.size > 0) {
      const allHave = [...providerSet].every((p) => providersFailed.has(p));
      if (allHave) allProviderFails.push(caseId);
    } else if (providersFailed.size === 1) {
      singleProviderFails.push({ caseId, provider: [...providersFailed][0]! });
    }
  }

  if (allProviderFails.length > 0) {
    lines.push("### All providers failed");
    lines.push(
      `These cases failed on every provider (${allProviderFails.length}): ${allProviderFails.join(", ")}. ` +
        "Likely dataset, KB content, or retrieval threshold/config — not a single model issue.",
    );
    lines.push("");
  }

  if (singleProviderFails.length > 0) {
    lines.push("### Single-provider failures");
    for (const { caseId, provider } of singleProviderFails.slice(0, 10)) {
      lines.push(`- **${caseId}**: only **${provider}** failed`);
    }
    if (singleProviderFails.length > 10) {
      lines.push(`- … ${singleProviderFails.length - 10} more single-provider cases`);
    }
    lines.push("");
  }

  const below = qualityFailures.filter((f) => f.taxonomy === "below_threshold_miss");
  if (below.length > 0) {
    lines.push("### Below-threshold misses");
    lines.push(
      `${below.length} case(s) returned no_relevant_results while a relevant doc appeared in candidates (score below threshold). ` +
        "Review ragThreshold/similarity for eval; production threshold was NOT changed for this eval.",
    );
    for (const f of below.slice(0, 5)) {
      lines.push(`- **${f.caseId}** (${f.provider}): ${f.reason}`);
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}