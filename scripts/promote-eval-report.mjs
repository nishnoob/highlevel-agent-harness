#!/usr/bin/env node
// Copies one eval run's report.html to evals/results/latest/<suite>/report.html.
// The README links point at the latest/ paths, which GitHub Pages serves, so they
// stay stable across runs. Only promote the run the README cites.
//
// Usage: npm run eval:promote -- <retrieval|no-tool|handover|booking|latency> <run-dir-name>

import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const RESULTS = resolve("evals/results");
// Retrieval runs live directly under evals/results; handover and booking have their own folder.
const SUITE_DIRS = {
  retrieval: RESULTS,
  "no-tool": join(RESULTS, "no-tool"),
  handover: join(RESULTS, "handover"),
  booking: join(RESULTS, "booking"),
  latency: join(RESULTS, "latency"),
};

const [suite, runId] = process.argv.slice(2);

if (!suite || !runId || !Object.hasOwn(SUITE_DIRS, suite) || runId.includes("/")) {
  console.error("Usage: npm run eval:promote -- <retrieval|no-tool|handover|booking|latency> <run-dir-name>");
  process.exit(1);
}

const source = join(SUITE_DIRS[suite], runId, "report.html");
if (!existsSync(source)) {
  console.error(`Not found: ${source}`);
  process.exit(1);
}

const targetDir = join(RESULTS, "latest", suite);
mkdirSync(targetDir, { recursive: true });
const target = join(targetDir, "report.html");
copyFileSync(source, target);
console.log(`promoted ${suite}/${runId} -> ${target}`);
