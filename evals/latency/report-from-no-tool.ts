import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import type { NoToolRunResults } from "../no-tool/report/types";
import { writeLatencyArtifactsFromNoTool } from "./report/write-report";

const USAGE = `Usage: npm run eval:latency:report -- <no-tool-run-dir-name>

Regenerates evals/results/latency/<same-timestamp-sha>/ from an existing no-tool results.json
without re-running agent turns.`;

function main(): number {
  const { values, positionals } = parseArgs({
    options: { help: { type: "boolean", default: false } },
    allowPositionals: true,
  });

  if (values.help || positionals.length === 0) {
    console.log(USAGE);
    return values.help || positionals.length === 0 ? (values.help ? 0 : 1) : 0;
  }

  const runId = positionals[0];
  if (runId.includes("/")) {
    console.error("run dir name must not contain /");
    return 1;
  }

  const sourcePath = join(resolve("evals/results/no-tool"), runId, "results.json");
  const raw = readFileSync(sourcePath, "utf8");
  const source = JSON.parse(raw) as NoToolRunResults;

  const { dir } = writeLatencyArtifactsFromNoTool({ source });
  console.log(`latency report: ${dir}/report.html`);
  console.log(`latency json:   ${dir}/results.json`);
  return 0;
}

try {
  process.exit(main());
} catch (err) {
  console.error(err);
  process.exit(1);
}