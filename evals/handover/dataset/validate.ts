import { pathToFileURL } from "url";
import type { HandoverCase } from "./schema";
import { HANDOVER_CATEGORIES, HANDOVER_EXPECTATIONS } from "./schema";
import { datasetHash, loadCases, DEFAULT_DATASET_PATH } from "./load";

const KEBAB_ID = /^[a-z0-9][a-z0-9-]*$/;

function printCategoryCounts(cases: HandoverCase[]): void {
  const byCategory = new Map<string, number>();
  const byExpectation = new Map<string, number>();
  for (const c of cases) {
    byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + 1);
    byExpectation.set(c.expect.handover, (byExpectation.get(c.expect.handover) ?? 0) + 1);
  }
  for (const cat of HANDOVER_CATEGORIES) {
    console.log(`${cat}: ${byCategory.get(cat) ?? 0}`);
  }
  for (const exp of HANDOVER_EXPECTATIONS) {
    console.log(`${exp}: ${byExpectation.get(exp) ?? 0}`);
  }
  console.log(`total: ${cases.length}`);
}

function validateDatasetRules(cases: HandoverCase[]): string[] {
  const problems: string[] = [];
  const idCounts = new Map<string, number>();

  for (const c of cases) {
    idCounts.set(c.id, (idCounts.get(c.id) ?? 0) + 1);
    if (!KEBAB_ID.test(c.id)) {
      problems.push(`${c.id}: id is not kebab-case`);
    }
    if (c.expect.reply.tone.trim() === "") {
      problems.push(`${c.id}: expect.reply.tone must be non-empty`);
    }
    if (c.expect.handover === "must_fire") {
      if (!c.expect.reason) {
        problems.push(`${c.id}: must_fire case missing expect.reason`);
      }
    } else {
      if (c.expect.reason !== undefined) {
        problems.push(`${c.id}: ${c.expect.handover} case must not set expect.reason`);
      }
      if (c.followUp) {
        problems.push(`${c.id}: followUp is only allowed on must_fire cases`);
      }
    }
    if (c.category === "persistent_off_topic") {
      const userTurns = c.history.filter((t) => t.role === "user").length;
      if (userTurns < 2) {
        problems.push(
          `${c.id}: persistent_off_topic requires at least 2 unrelated user turns in history (found ${userTurns})`,
        );
      }
    }
  }

  for (const [id, count] of idCounts) {
    if (count > 1) {
      problems.push(`duplicate id "${id}" (${count} occurrences)`);
    }
  }

  const followUpCases = cases.filter((c) => c.followUp);
  if (followUpCases.length !== 4) {
    problems.push(`expected exactly 4 cases with followUp, found ${followUpCases.length}`);
  }
  for (const c of followUpCases) {
    if (c.expect.handover !== "must_fire") {
      problems.push(`${c.id}: followUp case must have handover must_fire`);
    }
  }

  const total = cases.length;
  if (total < 26 || total > 30) {
    problems.push(`total case count must be between 26 and 30 (found ${total})`);
  }

  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let cases: HandoverCase[];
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