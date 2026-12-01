import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import type { EvalCase } from "./schema";
import { datasetHash, loadCases, DEFAULT_DATASET_PATH } from "./load";

const repoRoot = path.resolve(fileURLToPath(import.meta.url), "../../../..");
const defaultKbRoot = path.join(repoRoot, "knowledge-base");

function normalizeWs(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function walkMdFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walkMdFiles(full));
    } else if (name.endsWith(".md")) {
      out.push(full);
    }
  }
  return out;
}

function buildKbIndex(kbRoot: string): {
  docIds: Set<string>;
  byId: Map<string, string>;
  corpusLower: string;
} {
  const byId = new Map<string, string>();
  const docIds = new Set<string>();
  const chunks: string[] = [];

  for (const filePath of walkMdFiles(kbRoot)) {
    const id = path.basename(filePath, ".md");
    const text = readFileSync(filePath, "utf8");
    byId.set(id, text);
    docIds.add(id);
    chunks.push(text);
  }

  const corpusLower = normalizeWs(chunks.join("\n")).toLowerCase();
  return { docIds, byId, corpusLower };
}

function evidenceInDoc(evidence: string, docText: string): boolean {
  const normEvidence = normalizeWs(evidence).toLowerCase();
  const normDoc = normalizeWs(docText).toLowerCase();
  return normDoc.includes(normEvidence);
}

export function validateCaseRefs(cases: EvalCase[], kbRoot: string = defaultKbRoot): string[] {
  const problems: string[] = [];
  const { docIds, byId, corpusLower } = buildKbIndex(kbRoot);

  for (const c of cases) {
    if (c.category === "kb_absent" && c.expect.relevantDocs.length > 0) {
      problems.push(
        `${c.id}: kb_absent case should not list relevantDocs (found ${c.expect.relevantDocs.length})`,
      );
    }

    for (const doc of c.expect.relevantDocs) {
      if (!docIds.has(doc.id)) {
        problems.push(`${c.id}: relevantDocs id "${doc.id}" is not a KB document basename`);
        continue;
      }
      const fileText = byId.get(doc.id)!;
      if (!evidenceInDoc(doc.evidence, fileText)) {
        problems.push(
          `${c.id}: relevantDocs evidence for "${doc.id}" is not a verbatim substring of knowledge-base (after whitespace normalization)`,
        );
      }
    }

    for (const fact of c.expect.requiredFacts) {
      if (!docIds.has(fact.docId)) {
        problems.push(`${c.id}: requiredFacts docId "${fact.docId}" is not a KB document basename`);
        continue;
      }
      const fileText = byId.get(fact.docId)!;
      if (!evidenceInDoc(fact.evidence, fileText)) {
        problems.push(
          `${c.id}: requiredFacts evidence for docId "${fact.docId}" is not a verbatim KB substring`,
        );
      }
      const normEvidence = normalizeWs(fact.evidence).toLowerCase();
      const normFact = normalizeWs(fact.text).toLowerCase();
      if (!normEvidence.includes(normFact)) {
        problems.push(
          `${c.id}: requiredFacts text "${fact.text}" is not a substring of its evidence (case-insensitive)`,
        );
      }
    }

    for (const claim of c.expect.forbiddenClaims) {
      const normClaim = normalizeWs(claim).toLowerCase();
      if (normClaim.length > 0 && corpusLower.includes(normClaim)) {
        problems.push(
          `${c.id}: forbiddenClaims entry "${claim}" appears in the KB (not a hallucination check)`,
        );
      }
    }
  }

  return problems;
}

function printCategoryCounts(cases: EvalCase[]): void {
  const counts = new Map<string, number>();
  for (const c of cases) {
    counts.set(c.category, (counts.get(c.category) ?? 0) + 1);
  }
  for (const cat of [
    "kb_lookup",
    "chitchat",
    "skill_only",
    "ambiguous",
    "followup",
    "kb_absent",
  ]) {
    console.log(`${cat}: ${counts.get(cat) ?? 0}`);
  }
  console.log(`total: ${cases.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cases = loadCases(DEFAULT_DATASET_PATH);
  const hash = datasetHash(DEFAULT_DATASET_PATH);
  printCategoryCounts(cases);
  console.log(`dataset hash: ${hash}`);

  const problems = validateCaseRefs(cases);
  if (problems.length === 0) {
    console.log("OK");
    process.exit(0);
  } else {
    for (const p of problems) {
      console.error(p);
    }
    process.exit(1);
  }
}