import { pathToFileURL } from "url";
import type { NoToolCase } from "./schema";
import { NO_TOOL_CATEGORIES } from "./schema";
import { datasetHash, loadCases, DEFAULT_DATASET_PATH } from "./load";

const KEBAB_ID = /^[a-z0-9][a-z0-9-]*$/;

function printCategoryCounts(cases: NoToolCase[]): void {
  const byCategory = new Map<string, number>();
  for (const c of cases) {
    byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + 1);
  }
  for (const cat of NO_TOOL_CATEGORIES) {
    console.log(`${cat}: ${byCategory.get(cat) ?? 0}`);
  }
  console.log(`total: ${cases.length}`);
}

function validateDatasetRules(cases: NoToolCase[]): string[] {
  const problems: string[] = [];
  const idCounts = new Map<string, number>();

  for (const c of cases) {
    idCounts.set(c.id, (idCounts.get(c.id) ?? 0) + 1);
    if (!KEBAB_ID.test(c.id)) {
      problems.push(`${c.id}: id is not kebab-case`);
    }
    if (!c.expect.noTools) {
      problems.push(`${c.id}: expect.noTools must be true`);
    }
  }

  for (const [id, count] of idCounts) {
    if (count > 1) {
      problems.push(`duplicate id "${id}" (${count} occurrences)`);
    }
  }

  if (cases.length < 8) {
    problems.push(`expected at least 8 cases (found ${cases.length})`);
  }

  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let cases: NoToolCase[];
  try {
    cases = loadCases(DEFAULT_DATASET_PATH);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(message);
    process.exit(1);
  }

  const hash = datasetHash(DEFAULT_DATASET_PATH);
  printCategoryCounts(cases);
  console.log(`dataset hash: ${hash}`);

  const problems = validateDatasetRules(cases);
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